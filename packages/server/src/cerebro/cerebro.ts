import {
  type Ator,
  type Comando,
  type EstadoJogo,
  FECHAMENTO,
  type MensagemCliente,
  type MensagemServidor,
  type Publico,
  participacaoAtual,
  projetar,
  proximoPrazo,
  reduzir,
  rodadaEmAndamento,
  type Saida,
} from "@bdv/domain";
import type { Cliente, Credencial, Dependencias, Gravador } from "./tipos.ts";

export type Cerebro = {
  readonly codigo: string;
  estado(): EstadoJogo;
  /** Registra o cliente e manda o retrato; a presença é ligada na Task 5. */
  entrar(cliente: Cliente, credencial: Credencial): void;
  /** A mensagem já chega validada pelo schema (`conexao`). */
  receber(cliente: Cliente, mensagem: MensagemCliente): void;
  /** O socket fechou. */
  sair(cliente: Cliente): void;
  /** Comando da API (renomearJogo, encerrar). Lança se o `reduzir` lançar (já logado). */
  daMesa(comando: Comando): Saida;
  /** Manda o retrato a todos; a fila chama ao mudar a situação da gravação. */
  difundir(): void;
  fecharTodos(codigo: number): void;
  fecharTelao(codigo: number): void;
  /** Sem clientes, sem rodada `emAndamento`, sem timer e com o gravador vazio. */
  ocioso(): boolean;
  /** Cancela o timer. */
  desligar(): void;
};

type Conectado = { cliente: Cliente; credencial: Credencial };

const SEM_PERMISSAO: MensagemServidor = { tipo: "recusa", recusa: { codigo: "semPermissao" } };

/**
 * A autoridade de um jogo: guarda o estado, transforma mensagens em comandos com o ator certo
 * (spec §6.3), aplica o `reduzir`, agenda o `tique`, projeta um retrato por público e entrega o
 * estado novo ao gravador. Não conhece HTTP, WebSocket nem banco.
 */
export function criarCerebro(p: {
  estado: EstadoJogo;
  carga: string;
  deps: Dependencias;
  gravador: Gravador;
}): Cerebro {
  const { deps, gravador, carga } = p;
  const reduzirComando = deps.reduzir ?? reduzir;
  let estado = p.estado;
  let versao = 0;
  let cancelarTimer: (() => void) | null = null;
  const clientes = new Map<string, Conectado>();

  function publicoDe(credencial: Credencial): Publico {
    switch (credencial.papel) {
      case "organizador":
        return { tipo: "organizador" };
      case "telao":
        return { tipo: "telao" };
      case "jogador": {
        const atual = participacaoAtual(estado, credencial.identidade);
        return atual === null
          ? { tipo: "visitante", identidade: credencial.identidade }
          : { tipo: "jogador", participacaoId: atual.id };
      }
    }
  }

  /** Manda o retrato ao cliente; no `naoExiste`, fecha com 4404 e o tira da lista. */
  function enviarRetrato({ cliente, credencial }: Conectado): void {
    const retrato = projetar(estado, publicoDe(credencial));
    if (retrato.tipo === "naoExiste") {
      clientes.delete(cliente.id);
      cliente.fechar(FECHAMENTO.naoExiste);
      return;
    }
    versao += 1;
    cliente.enviar({
      tipo: "retrato",
      carga,
      versao,
      gravacao: credencial.papel === "organizador" ? gravador.situacao() : null,
      retrato,
    });
  }

  function difundir(): void {
    for (const conectado of [...clientes.values()]) enviarRetrato(conectado);
  }

  function reagendar(): void {
    cancelarTimer?.();
    cancelarTimer = null;
    const prazo = proximoPrazo(estado);
    if (prazo === null) return;
    cancelarTimer = deps.agendar(
      () => {
        cancelarTimer = null;
        aplicar({ tipo: "sistema" }, { tipo: "tique" }, null);
      },
      Math.max(0, prazo - deps.agora()),
    );
  }

  /**
   * O passo de comando. É síncrono de propósito: sem nenhum `await` aqui dentro, o event loop
   * do Node garante que os comandos são aplicados um por vez, na ordem em que chegam.
   * Devolve `null` se o `reduzir` lançou.
   */
  function aplicar(ator: Ator, comando: Comando, origem: Cliente | null): Saida | null {
    const agora = deps.agora();
    let saida: Saida;
    try {
      saida = reduzirComando(estado, ator, comando, agora);
    } catch (e) {
      // Só o tipo do comando: o comando inteiro pode levar a identidade.
      deps.log.erro("reduzir lançou", {
        comando: comando.tipo,
        codigo: estado.codigo,
        erro: e instanceof Error ? e.message : String(e),
      });
      origem?.enviar({ tipo: "erro", erro: "interno" });
      return null;
    }
    if (!saida.ok) {
      // Recusa de comando do servidor (`tique`, presença) é esperada e fica em silêncio.
      origem?.enviar({ tipo: "recusa", recusa: saida.recusa });
      return saida;
    }
    const anterior = estado;
    estado = saida.estado;
    reagendar();
    // O retrato sai antes da gravação (spec §4).
    difundir();
    gravador.enfileirar(anterior, estado, saida.eventos, agora);
    return saida;
  }

  /** A tabela de atores (spec §6.3): `null` é `semPermissao` sem chamar o `reduzir` (CEN-57). */
  function traduzir(
    credencial: Credencial,
    mensagem: MensagemCliente,
  ): { ator: Ator; comando: Comando } | null {
    switch (credencial.papel) {
      case "telao":
        return null;
      case "jogador": {
        if (mensagem.tipo === "pedirEntrada")
          return {
            ator: { tipo: "sistema" },
            comando: {
              tipo: "pedirEntrada",
              participacaoId: deps.novoId(),
              identidade: credencial.identidade,
              organizador: credencial.organizador,
              nome: mensagem.nome,
              avatar: mensagem.avatar,
            },
          };
        if (
          mensagem.tipo !== "responder" &&
          mensagem.tipo !== "sair" &&
          mensagem.tipo !== "renomear"
        )
          return null;
        const atual = participacaoAtual(estado, credencial.identidade);
        if (atual === null) return null;
        return { ator: { tipo: "jogador", participacaoId: atual.id }, comando: mensagem };
      }
      case "organizador": {
        const ator: Ator = { tipo: "organizador" };
        switch (mensagem.tipo) {
          case "pedirEntrada":
          case "responder":
          case "sair":
          case "renomear":
            return null;
          case "jogar":
          case "desempatar":
            return {
              ator,
              comando: { tipo: mensagem.tipo, rodadaId: deps.novoId(), sorteio: deps.sorteio() },
            };
          default:
            return { ator, comando: mensagem };
        }
      }
    }
  }

  reagendar();

  return {
    codigo: estado.codigo,
    estado: () => estado,
    entrar(cliente, credencial) {
      const conectado = { cliente, credencial };
      clientes.set(cliente.id, conectado);
      enviarRetrato(conectado);
    },
    receber(cliente, mensagem) {
      const conectado = clientes.get(cliente.id);
      const traduzido = conectado === undefined ? null : traduzir(conectado.credencial, mensagem);
      if (traduzido === null) {
        cliente.enviar(SEM_PERMISSAO);
        return;
      }
      aplicar(traduzido.ator, traduzido.comando, cliente);
    },
    sair(cliente) {
      clientes.delete(cliente.id);
    },
    daMesa(comando) {
      const saida = aplicar({ tipo: "organizador" }, comando, null);
      if (saida === null) throw new Error(`O comando ${comando.tipo} falhou no cérebro.`);
      return saida;
    },
    difundir,
    fecharTodos(codigo) {
      for (const { cliente } of [...clientes.values()]) cliente.fechar(codigo);
      clientes.clear();
    },
    fecharTelao(codigo) {
      for (const { cliente, credencial } of [...clientes.values()]) {
        if (credencial.papel !== "telao") continue;
        clientes.delete(cliente.id);
        cliente.fechar(codigo);
      }
    },
    ocioso: () =>
      clientes.size === 0 &&
      rodadaEmAndamento(estado) === null &&
      cancelarTimer === null &&
      gravador.vazia(),
    desligar() {
      cancelarTimer?.();
      cancelarTimer = null;
    },
  };
}

import {
  type Ator,
  type Comando,
  type EstadoJogo,
  FECHAMENTO,
  type MensagemCliente,
  type MensagemServidor,
  PRAZO_PING_IMEDIATO_MS,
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
  /**
   * Registra o cliente, conta o socket na presença da identidade (spec §6.4) e manda o retrato.
   * Se a identidade já tem socket, verifica os antigos antes de contar o novo.
   */
  entrar(cliente: Cliente, credencial: Credencial): void;
  /** A mensagem já chega validada pelo schema (`conexao`). */
  receber(cliente: Cliente, mensagem: MensagemCliente): void;
  /** O socket fechou. Idempotente: cliente desconhecido é ignorado. */
  sair(cliente: Cliente): void;
  /**
   * Comando da API (renomearJogo, encerrar). Lança se o `reduzir` lançar (já logado) ou se o
   * cérebro estiver desligado.
   */
  daMesa(comando: Comando): Saida;
  /** Manda o retrato a todos; a fila chama ao mudar a situação da gravação. */
  difundir(): void;
  fecharTodos(codigo: number): void;
  fecharTelao(codigo: number): void;
  /** Sem clientes, sem rodada `emAndamento`, sem timer e com o gravador vazio. */
  ocioso(): boolean;
  /**
   * Cancela o timer e é terminal (o salão descarregou ou esqueceu o jogo): `entrar` fecha o
   * cliente com `reiniciando` sem registrá-lo; `receber`, `sair`, o `tique` e a gravação não fazem
   * mais nada; `daMesa` lança.
   */
  desligar(): void;
};

type Conectado = { cliente: Cliente; credencial: Credencial };

/** O público de uma credencial no estado dado: o jogador sem participação é visitante. */
export function publicoDe(estado: EstadoJogo, credencial: Credencial): Publico {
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
  let desligado = false;
  const clientes = new Map<string, Conectado>();
  // Presença por identidade (spec §6.4). Os sockets dos dois conjuntos recebem retratos e
  // comandam; só os `contados` valem para a presença.
  const contados = new Map<string, Set<Cliente>>();
  /** Sockets novos esperando a verificação dos antigos. */
  const aguardando = new Map<string, Set<Cliente>>();
  /** Para cada socket aguardando, os antigos que ainda não responderam ao ping imediato. */
  const esperas = new Map<Cliente, Set<Cliente>>();
  /** Contagem que chegou a 0 com alguém aguardando: o `desconectou` sai na promoção. */
  const quedasAdiadas = new Set<string>();

  /** Manda o retrato ao cliente; no `naoExiste`, fecha com 4404 e o tira da lista. */
  function enviarRetrato({ cliente, credencial }: Conectado): void {
    const retrato = projetar(estado, publicoDe(estado, credencial));
    if (retrato.tipo === "naoExiste") {
      // Só acontece com jogo encerrado, em que a presença já não vale: nada vai ao domínio.
      esquecer(cliente);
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
    if (desligado) return null;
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

  /**
   * Manda `conectou`/`desconectou` em nome da participação atual da identidade. Só vale para
   * `ativo` ou `pendente` em jogo não encerrado (spec §6.4); a recusa seria silenciosa de todo
   * jeito. Devolve `true` se o comando foi aceito, e portanto já difundiu.
   */
  function presenca(identidade: string, tipo: "conectou" | "desconectou"): boolean {
    if (estado.encerrado) return false;
    const atual = participacaoAtual(estado, identidade);
    if (atual === null || (atual.estado !== "ativo" && atual.estado !== "pendente")) return false;
    return aplicar({ tipo: "jogador", participacaoId: atual.id }, { tipo }, null)?.ok === true;
  }

  function conjunto(mapa: Map<string, Set<Cliente>>, identidade: string): Set<Cliente> {
    let s = mapa.get(identidade);
    if (s === undefined) {
      s = new Set();
      mapa.set(identidade, s);
    }
    return s;
  }

  function tamanho(mapa: Map<string, Set<Cliente>>, identidade: string): number {
    return mapa.get(identidade)?.size ?? 0;
  }

  /** Tira do conjunto da identidade; devolve se estava lá. Conjunto vazio sai do mapa. */
  function tirarDe(mapa: Map<string, Set<Cliente>>, identidade: string, c: Cliente): boolean {
    const s = mapa.get(identidade);
    if (s === undefined || !s.delete(c)) return false;
    if (s.size === 0) mapa.delete(identidade);
    return true;
  }

  /**
   * Conta o socket novo da identidade. Sem socket contado, é a passagem de 0 para 1. Com
   * sockets contados, o novo aguarda o ping imediato aos antigos (o antigo pode ser um zumbi).
   * Devolve `true` se o `conectou` já difundiu o retrato.
   */
  function contar(cliente: Cliente, identidade: string): boolean {
    const antigos = contados.get(identidade);
    if (antigos === undefined) {
      conjunto(contados, identidade).add(cliente);
      return presenca(identidade, "conectou");
    }
    conjunto(aguardando, identidade).add(cliente);
    // O conjunto fica pronto antes do primeiro `verificar`: o `vivo` pode vir na hora.
    const pendentes = new Set(antigos);
    esperas.set(cliente, pendentes);
    for (const antigo of [...pendentes])
      antigo.verificar(PRAZO_PING_IMEDIATO_MS, {
        vivo: () => {
          if (pendentes.delete(antigo)) resolver(cliente);
        },
        morto: () => {
          // Já resolvido: respondeu antes ou fechou sozinho.
          if (!pendentes.delete(antigo)) return;
          if (clientes.has(antigo.id)) {
            antigo.encerrar();
            esquecer(antigo);
          }
          resolver(cliente);
        },
      });
    return false;
  }

  /**
   * Promove o socket que aguardava, quando todos os antigos estão resolvidos. Se a contagem
   * estava em 0, manda o `desconectou` adiado e só então o `conectou` (spec §6.4): a folga de
   * quem volta conta do `conectou` novo.
   */
  function resolver(novo: Cliente): void {
    const antigos = esperas.get(novo);
    if (antigos === undefined || antigos.size > 0) return;
    esperas.delete(novo);
    const conectado = clientes.get(novo.id);
    if (conectado?.credencial.papel !== "jogador") return;
    const identidade = conectado.credencial.identidade;
    if (!tirarDe(aguardando, identidade, novo)) return;
    const estavaEmZero = tamanho(contados, identidade) === 0;
    conjunto(contados, identidade).add(novo);
    if (!estavaEmZero) return;
    if (quedasAdiadas.delete(identidade)) presenca(identidade, "desconectou");
    presenca(identidade, "conectou");
  }

  /**
   * Tira o cliente de tudo. Idempotente: o `close` real chega depois do `encerrar`. Se a
   * contagem da identidade chegou a 0, manda `desconectou`, ou o adia se há socket aguardando.
   */
  function esquecer(cliente: Cliente): void {
    const conectado = clientes.get(cliente.id);
    if (conectado === undefined) return;
    clientes.delete(cliente.id);
    esperas.delete(cliente);
    if (conectado.credencial.papel !== "jogador") return;
    const identidade = conectado.credencial.identidade;
    const eraContado = tirarDe(contados, identidade, cliente);
    tirarDe(aguardando, identidade, cliente);
    if (tamanho(contados, identidade) === 0 && (eraContado || quedasAdiadas.has(identidade))) {
      if (tamanho(aguardando, identidade) > 0) quedasAdiadas.add(identidade);
      else {
        quedasAdiadas.delete(identidade);
        presenca(identidade, "desconectou");
      }
    }
    // Um antigo que fechou conta como resolvido para quem o esperava.
    for (const [novo, pendentes] of [...esperas]) if (pendentes.delete(cliente)) resolver(novo);
  }

  reagendar();

  return {
    codigo: estado.codigo,
    estado: () => estado,
    entrar(cliente, credencial) {
      if (desligado) {
        // O 4410 é só do jogo apagado, que o DELETE manda explícito: aqui o cliente volta sozinho.
        cliente.fechar(FECHAMENTO.reiniciando);
        return;
      }
      const conectado = { cliente, credencial };
      clientes.set(cliente.id, conectado);
      const difundiu = credencial.papel === "jogador" && contar(cliente, credencial.identidade);
      if (!difundiu) enviarRetrato(conectado);
    },
    receber(cliente, mensagem) {
      if (desligado) return;
      const conectado = clientes.get(cliente.id);
      const traduzido = conectado === undefined ? null : traduzir(conectado.credencial, mensagem);
      if (traduzido === null) {
        cliente.enviar(SEM_PERMISSAO);
        return;
      }
      const { comando } = traduzido;
      const saida = aplicar(traduzido.ator, comando, cliente);
      // A participação nasce `online` e herda os sockets da identidade, que a presença conta por
      // identidade. Sem socket nenhum (corrida), não fica um online fantasma.
      if (
        comando.tipo === "pedirEntrada" &&
        saida?.ok === true &&
        tamanho(contados, comando.identidade) + tamanho(aguardando, comando.identidade) === 0
      )
        presenca(comando.identidade, "desconectou");
    },
    sair: esquecer,
    daMesa(comando) {
      if (desligado) throw new Error(`O cérebro de ${estado.codigo} está desligado.`);
      const saida = aplicar({ tipo: "organizador" }, comando, null);
      if (saida === null) throw new Error(`O comando ${comando.tipo} falhou no cérebro.`);
      return saida;
    },
    difundir,
    fecharTodos(codigo) {
      for (const { cliente } of [...clientes.values()]) cliente.fechar(codigo);
      // Todos saem juntos, sem mandar presença ao domínio.
      clientes.clear();
      contados.clear();
      aguardando.clear();
      esperas.clear();
      quedasAdiadas.clear();
    },
    fecharTelao(codigo) {
      for (const { cliente, credencial } of [...clientes.values()]) {
        if (credencial.papel !== "telao") continue;
        esquecer(cliente);
        cliente.fechar(codigo);
      }
    },
    ocioso: () =>
      clientes.size === 0 &&
      rodadaEmAndamento(estado) === null &&
      cancelarTimer === null &&
      gravador.vazia(),
    desligar() {
      desligado = true;
      cancelarTimer?.();
      cancelarTimer = null;
    },
  };
}

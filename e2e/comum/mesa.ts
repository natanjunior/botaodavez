/**
 * A mesa do organizador sem navegador, para o e2e do jogador: cria o jogo pela API e comanda pelo
 * WebSocket, como a mesa de verdade faria. Cada comando espera o retrato que o reflete.
 */
import type { MensagemServidor, Resposta, Retrato } from "../../packages/domain/src/index.ts"; // nunca "@bdv/domain" em e2e/
import { novoSegredo } from "../../packages/server/src/aleatorio.ts";
import {
  type ClienteTeste,
  conectar,
  responderQuandoPossivel,
} from "../../packages/server/src/teste/cliente-ws.ts";
import { JWT_E2E, ORIGEM_E2E, SERVIDOR_E2E, WS_E2E } from "./constantes.ts";

export type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

const PRAZO_PADRAO_MS = 10_000;

const cabecalhos = {
  authorization: `Bearer ${JWT_E2E}`,
  origin: ORIGEM_E2E,
  "content-type": "application/json",
};

/** Um jogo novo do organizador do e2e; devolve o código. */
export async function criarJogoE2e(): Promise<string> {
  const resposta = await fetch(`${SERVIDOR_E2E}/api/jogos`, {
    method: "POST",
    headers: cabecalhos,
  });
  if (resposta.status !== 201) throw new Error(`POST /api/jogos deu ${resposta.status}`);
  const { codigo } = (await resposta.json()) as { codigo: string };
  return codigo;
}

export type Mesa = {
  retrato(): RetratoJogo;
  esperar(condicao: (r: RetratoJogo) => boolean, prazoMs?: number): Promise<RetratoJogo>;
  /** O `participacaoId` de quem tem esse nome, entre os jogadores ou os pedidos. */
  idDe(nome: string): string;
  aceitar(nome: string): Promise<void>;
  recusar(nome: string): Promise<void>;
  escalar(nomes: string[]): Promise<void>;
  jogar(): Promise<void>;
  parar(): Promise<void>;
  fecharSem(nome: string): Promise<void>;
  dividir(): Promise<void>;
  desempatar(): Promise<void>;
  tirar(nome: string): Promise<void>;
  renomearJogo(nome: string): Promise<void>;
  encerrar(): Promise<void>;
  /** Derruba o socket da mesa (CEN-42). */
  fechar(): void;
  /** `DELETE /api/jogos/:codigo` com a confirmação pelo código. */
  apagar(): Promise<void>;
};

type Ouvinte = (m: MensagemServidor) => void;

/** As mensagens do cliente, entregues a quem estiver ouvindo; o `proximo` só aceita um à espera. */
function ouvir(cliente: ClienteTeste): { ouvintes: Set<Ouvinte>; fechou: () => boolean } {
  const ouvintes = new Set<Ouvinte>();
  let fechado = false;
  void cliente.fechou.then(() => {
    fechado = true;
  });
  void (async () => {
    while (!fechado) {
      try {
        const m = await cliente.proximo(undefined, 60_000);
        for (const ouvinte of [...ouvintes]) ouvinte(m);
      } catch {
        // prazo sem mensagem: segue ouvindo; fechado: o laço termina
      }
    }
  })();
  return { ouvintes, fechou: () => fechado };
}

export async function abrirMesa(codigo: string): Promise<Mesa> {
  const cliente = conectar(
    WS_E2E,
    codigo,
    { tipo: "ola", papel: "organizador", jwt: JWT_E2E },
    { origin: ORIGEM_E2E },
  );
  const { ouvintes } = ouvir(cliente);
  let ultimo: Retrato | null = null;
  ouvintes.add((m) => {
    if (m.tipo === "retrato") ultimo = m.retrato;
  });

  const ultimoJogo = (): RetratoJogo | null =>
    ultimo !== null && (ultimo as Retrato).tipo === "jogo" ? (ultimo as RetratoJogo) : null;

  /**
   * Espera um retrato que cumpra a condição (o atual conta, se `vale` com `atualConta`); uma
   * `recusa` vinda no caminho vira exceção com o código, se `recusaFalha`.
   */
  function aguardar<R extends Retrato>(
    condicao: (r: Retrato) => r is R,
    opcoes: { prazoMs?: number; atualConta: boolean; recusaFalha: boolean; oQue: string },
  ): Promise<R> {
    const prazoMs = opcoes.prazoMs ?? PRAZO_PADRAO_MS;
    return new Promise<R>((resolver, rejeitar) => {
      if (opcoes.atualConta && ultimo !== null && condicao(ultimo)) {
        resolver(ultimo);
        return;
      }
      const limite = setTimeout(() => {
        ouvintes.delete(ouvinte);
        rejeitar(
          new Error(
            `A mesa não viu ${opcoes.oQue} em ${prazoMs} ms. Último retrato: ${JSON.stringify(ultimo)}`,
          ),
        );
      }, prazoMs);
      const ouvinte: Ouvinte = (m) => {
        if (m.tipo === "recusa" && opcoes.recusaFalha) {
          clearTimeout(limite);
          ouvintes.delete(ouvinte);
          rejeitar(new Error(`A mesa recebeu a recusa ${m.recusa.codigo} (${opcoes.oQue})`));
        } else if (m.tipo === "retrato" && condicao(m.retrato)) {
          clearTimeout(limite);
          ouvintes.delete(ouvinte);
          resolver(m.retrato);
        }
      };
      ouvintes.add(ouvinte);
    });
  }

  const ehJogo =
    (condicao: (r: RetratoJogo) => boolean) =>
    (r: Retrato): r is RetratoJogo =>
      r.tipo === "jogo" && condicao(r);

  await aguardar(
    ehJogo(() => true),
    { atualConta: true, recusaFalha: false, oQue: "o primeiro retrato jogo" },
  );

  const retrato = (): RetratoJogo => {
    const r = ultimoJogo();
    if (r === null) throw new Error(`A mesa não está num retrato jogo: ${JSON.stringify(ultimo)}`);
    return r;
  };

  function idDe(nome: string): string {
    const r = retrato();
    const achado =
      r.jogadores.find((j) => j.nome === nome) ?? r.pedidos.find((p) => p.nome === nome);
    if (achado === undefined) throw new Error(`Ninguém chamado ${nome} na mesa`);
    return achado.participacaoId;
  }

  /** Manda o comando e espera o retrato `jogo` que o reflete; a recusa vira exceção. */
  async function comandar(
    mensagem: Record<string, unknown>,
    reflete: (r: RetratoJogo) => boolean,
  ): Promise<void> {
    const esperado = aguardar(ehJogo(reflete), {
      atualConta: false,
      recusaFalha: true,
      oQue: String(mensagem.tipo),
    });
    cliente.mandar(mensagem);
    await esperado;
  }

  const mesmos = (a: string[], b: string[]) =>
    a.length === b.length && a.every((id) => b.includes(id));

  return {
    retrato,
    esperar: (condicao, prazoMs = PRAZO_PADRAO_MS) =>
      aguardar(ehJogo(condicao), {
        prazoMs,
        atualConta: true,
        recusaFalha: false,
        oQue: "a condição esperada",
      }),
    idDe,
    async aceitar(nome) {
      const participacaoId = idDe(nome);
      await comandar({ tipo: "aceitar", participacaoId }, (r) =>
        r.jogadores.some((j) => j.participacaoId === participacaoId),
      );
    },
    async recusar(nome) {
      const participacaoId = idDe(nome);
      await comandar(
        { tipo: "recusar", participacaoId },
        (r) => !r.pedidos.some((p) => p.participacaoId === participacaoId),
      );
    },
    async escalar(nomes) {
      const participacaoIds = nomes.map(idDe);
      await comandar({ tipo: "escalar", participacaoIds }, (r) =>
        mesmos(r.escalacao, participacaoIds),
      );
    },
    async jogar() {
      const antes = retrato().rodada?.id ?? null;
      await comandar(
        { tipo: "jogar" },
        (r) => r.rodada !== null && r.rodada.id !== antes && r.rodada.estado === "emAndamento",
      );
    },
    async parar() {
      const rodadaId = retrato().rodada?.id;
      await comandar(
        { tipo: "parar" },
        (r) => r.rodada !== null && r.rodada.id === rodadaId && r.rodada.estado === "parada",
      );
    },
    async fecharSem(nome) {
      const participacaoId = idDe(nome);
      const rodadaId = retrato().rodada?.id;
      await comandar(
        { tipo: "fecharSem", participacaoId },
        (r) =>
          r.rodada !== null &&
          r.rodada.id === rodadaId &&
          (r.rodada.respostas[participacaoId] !== undefined || r.rodada.estado !== "emAndamento"),
      );
    },
    async dividir() {
      await comandar({ tipo: "dividirEmpate" }, (r) => r.empate === null);
    },
    async desempatar() {
      const antes = retrato().rodada?.id ?? null;
      await comandar(
        { tipo: "desempatar" },
        (r) => r.rodada !== null && r.rodada.id !== antes && r.rodada.desempateDe !== null,
      );
    },
    async tirar(nome) {
      const participacaoId = idDe(nome);
      await comandar(
        { tipo: "tirarDoJogo", participacaoId },
        (r) => !r.jogadores.some((j) => j.participacaoId === participacaoId),
      );
    },
    async renomearJogo(nome) {
      await comandar({ tipo: "renomearJogo", nome }, (r) => r.nomeJogo === nome);
    },
    async encerrar() {
      const esperado = aguardar((r): r is Retrato => r.tipo === "fim", {
        atualConta: false,
        recusaFalha: true,
        oQue: "o fim do jogo",
      });
      cliente.mandar({ tipo: "encerrar" });
      await esperado;
    },
    fechar() {
      cliente.fechar();
    },
    async apagar() {
      const resposta = await fetch(`${SERVIDOR_E2E}/api/jogos/${codigo}`, {
        method: "DELETE",
        headers: cabecalhos,
        body: JSON.stringify({ confirmacao: codigo }),
      });
      if (resposta.status !== 204)
        throw new Error(`DELETE /api/jogos/${codigo} deu ${resposta.status}`);
    },
  };
}

/** Um jogador sem navegador (para o empate do CEN-46): token próprio, pede entrada e responde. */
export async function jogadorRobo(
  codigo: string,
  nome: string,
): Promise<{
  pedir(): void;
  responder(rodadaId: string, resposta: Resposta): void;
  fechar(): void;
}> {
  const cliente = conectar(
    WS_E2E,
    codigo,
    { tipo: "ola", papel: "jogador", token: novoSegredo() },
    { origin: ORIGEM_E2E },
  );
  await cliente.aberto;
  // o primeiro retrato (entrar) diz que o `ola` foi aceito
  await cliente.proximo("retrato", PRAZO_PADRAO_MS);
  return {
    pedir() {
      cliente.mandar({
        tipo: "pedirEntrada",
        nome,
        avatar: { estilo: "fun-emoji", semente: nome },
      });
    },
    responder(rodadaId, resposta) {
      // agenda: o tempo sai depois de chegada + amarelo + ms (S-05); o resto, na hora
      void responderQuandoPossivel(cliente, rodadaId, resposta);
    },
    fechar() {
      cliente.fechar();
    },
  };
}

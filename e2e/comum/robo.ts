/**
 * Um jogador sem navegador para o e2e da mesa: token próprio, fala com o servidor do e2e pelo
 * WebSocket como o celular falaria. Cada ação espera o retrato que a reflete.
 */
import type { MensagemServidor, Resposta, Retrato } from "../../packages/domain/src/index.ts"; // nunca "@bdv/domain" em e2e/
import { novoSegredo } from "../../packages/server/src/aleatorio.ts";
import {
  type ClienteTeste,
  conectar,
  esperaDoTempo,
} from "../../packages/server/src/teste/cliente-ws.ts";
import { ORIGEM_E2E, WS_E2E } from "./constantes.ts";

const PRAZO_PADRAO_MS = 10_000;

export type Robo = {
  nome: string;
  /** Manda pedirEntrada e espera o retrato aguardando. */
  pedir(): Promise<void>;
  /** Espera a rodada em andamento com ele escalado e responde. */
  responder(r: Resposta): Promise<void>;
  /** Fecha o socket (a mesa vê OFFLINE). */
  cair(): Promise<void>;
  /** Reconecta com o mesmo token. */
  voltar(): Promise<void>;
  renomear(nome: string): Promise<void>;
  esperar(condicao: (r: Retrato) => boolean, prazoMs?: number): Promise<Retrato>;
};

/** Os robôs com socket aberto; o `test` do `apoio-mesa.ts` fecha todos ao fim de cada teste. */
const abertos = new Set<{ fechar(): void }>();

export function fecharRobos(): void {
  for (const robo of [...abertos]) robo.fechar();
  abertos.clear();
}

type Ouvinte = (m: MensagemServidor) => void;

export async function criarRobo(codigo: string, nomeInicial: string): Promise<Robo> {
  const token = novoSegredo();
  const avatar = { estilo: "fun-emoji", semente: nomeInicial };
  const ouvintes = new Set<Ouvinte>();
  let cliente: ClienteTeste | null = null;
  let ultimo: Retrato | null = null;
  let nome = nomeInicial;

  const fechavel = {
    fechar() {
      cliente?.fechar();
      cliente = null;
    },
  };

  /** Lê as mensagens deste cliente até ele fechar e as entrega aos ouvintes. */
  function bombear(c: ClienteTeste) {
    let fechado = false;
    void c.fechou.then(() => {
      fechado = true;
    });
    void (async () => {
      while (!fechado) {
        try {
          const m = await c.proximo(undefined, 60_000);
          if (m.tipo === "retrato") ultimo = m.retrato;
          for (const ouvinte of [...ouvintes]) ouvinte(m);
        } catch {
          // prazo sem mensagem: segue ouvindo; fechado: o laço termina
        }
      }
    })();
  }

  /** Espera um retrato que cumpra a condição; o atual conta. Uma recusa vira exceção. */
  function esperar(
    condicao: (r: Retrato) => boolean,
    prazoMs = PRAZO_PADRAO_MS,
    oQue = "a condição esperada",
  ): Promise<Retrato> {
    return new Promise<Retrato>((resolver, rejeitar) => {
      if (ultimo !== null && condicao(ultimo)) {
        resolver(ultimo);
        return;
      }
      const limite = setTimeout(() => {
        ouvintes.delete(ouvinte);
        rejeitar(
          new Error(
            `O robô ${nome} não viu ${oQue} em ${prazoMs} ms. Último retrato: ${JSON.stringify(ultimo)}`,
          ),
        );
      }, prazoMs);
      const ouvinte: Ouvinte = (m) => {
        if (m.tipo === "recusa") {
          clearTimeout(limite);
          ouvintes.delete(ouvinte);
          rejeitar(new Error(`O robô ${nome} recebeu a recusa ${m.recusa.codigo} (${oQue})`));
        } else if (m.tipo === "retrato" && condicao(m.retrato)) {
          clearTimeout(limite);
          ouvintes.delete(ouvinte);
          resolver(m.retrato);
        }
      };
      ouvintes.add(ouvinte);
    });
  }

  async function ligar() {
    ultimo = null;
    const c = conectar(
      WS_E2E,
      codigo,
      { tipo: "ola", papel: "jogador", token },
      { origin: ORIGEM_E2E },
    );
    cliente = c;
    abertos.add(fechavel);
    bombear(c);
    await c.aberto;
    // o primeiro retrato diz que o `ola` foi aceito
    await esperar(() => true, PRAZO_PADRAO_MS, "o primeiro retrato");
  }

  function mandar(m: Record<string, unknown>) {
    if (cliente === null) throw new Error(`O robô ${nome} está sem conexão`);
    cliente.mandar(m);
  }

  /** A rodada em andamento em que ele está escalado e ainda não respondeu. */
  const rodadaParaResponder = (r: Retrato) =>
    r.tipo === "jogo" &&
    r.eu !== null &&
    r.rodada !== null &&
    r.rodada.estado === "emAndamento" &&
    r.rodada.escalados.includes(r.eu) &&
    !r.rodada.respondeu.includes(r.eu);

  await ligar();

  return {
    get nome() {
      return nome;
    },
    async pedir() {
      const esperado = esperar(
        (r) => r.tipo === "aguardando",
        PRAZO_PADRAO_MS,
        "o retrato aguardando",
      );
      mandar({ tipo: "pedirEntrada", nome, avatar });
      await esperado;
    },
    async responder(resposta) {
      const retrato = await esperar(
        rodadaParaResponder,
        PRAZO_PADRAO_MS,
        "a rodada para responder",
      );
      if (retrato.tipo !== "jogo" || retrato.rodada === null || retrato.eu === null) return;
      const { id: rodadaId } = retrato.rodada;
      const eu = retrato.eu;
      // o retrato atual ainda não cumpre: ele não respondeu (`rodadaParaResponder`)
      const esperado = esperar(
        (r) =>
          r.tipo !== "jogo" ||
          r.rodada === null ||
          r.rodada.id !== rodadaId ||
          r.rodada.estado !== "emAndamento" ||
          r.rodada.respondeu.includes(eu),
        PRAZO_PADRAO_MS,
        "a resposta registrada",
      );
      // o anti-trapaça (S-05): o tempo só sai depois de chegada + amarelo + ms
      if (resposta.tipo === "tempo" && cliente !== null) {
        const espera = esperaDoTempo(cliente, rodadaId, resposta.ms);
        if (espera > 0) await new Promise((ok) => setTimeout(ok, espera));
      }
      mandar({ tipo: "responder", rodadaId, resposta });
      await esperado;
    },
    async cair() {
      const c = cliente;
      if (c === null) return;
      fechavel.fechar();
      abertos.delete(fechavel);
      await c.fechou;
    },
    async voltar() {
      if (cliente !== null) throw new Error(`O robô ${nome} já está conectado`);
      await ligar();
    },
    async renomear(novo) {
      const esperado = esperar(
        (r) =>
          (r.tipo === "aguardando" && r.nome === novo) ||
          (r.tipo === "jogo" &&
            r.jogadores.some((j) => j.participacaoId === r.eu && j.nome === novo)),
        PRAZO_PADRAO_MS,
        `o nome ${novo}`,
      );
      mandar({ tipo: "renomear", nome: novo, avatar });
      await esperado;
      nome = novo;
    },
    esperar: (condicao, prazoMs) => esperar(condicao, prazoMs),
  };
}

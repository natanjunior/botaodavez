/**
 * Um socket de organizador que só ouve: nunca manda comando. Guarda todo retrato recebido, para o
 * teste ver o que um comando de outro causou e provar, sem espera fixa, que nenhum outro saiu:
 * depois de um comando sabido, o próximo retrato que chega é o que ele causou.
 */
import type { Retrato } from "../../packages/domain/src/index.ts"; // nunca "@bdv/domain" em e2e/
import { conectar } from "../../packages/server/src/teste/cliente-ws.ts";
import { JWT_E2E, ORIGEM_E2E, WS_E2E } from "./constantes.ts";
import type { RetratoJogo } from "./mesa.ts";

const PRAZO_PADRAO_MS = 10_000;

export type Observador = {
  /** O último retrato recebido; lança se ele não for um retrato `jogo`. */
  retrato(): RetratoJogo;
  /** O atual conta; senão, o primeiro dos próximos que cumprir a condição. */
  esperar(condicao: (r: RetratoJogo) => boolean, prazoMs?: number): Promise<RetratoJogo>;
  /** Os retratos `jogo` recebidos depois da `marca`, na ordem. */
  retratosDesde(marca: number): RetratoJogo[];
  /** Quantos retratos chegaram até agora. */
  marca(): number;
  fechar(): void;
};

const ehJogo = (r: Retrato | undefined): r is RetratoJogo => r?.tipo === "jogo";

export async function observar(codigo: string): Promise<Observador> {
  const cliente = conectar(
    WS_E2E,
    codigo,
    { tipo: "ola", papel: "organizador", jwt: JWT_E2E },
    { origin: ORIGEM_E2E },
  );
  const retratos: Retrato[] = [];
  const ouvintes = new Set<(r: Retrato) => void>();
  let fechado = false;
  void cliente.fechou.then(() => {
    fechado = true;
  });
  void (async () => {
    while (!fechado) {
      try {
        const { retrato } = await cliente.proximo("retrato", 60_000);
        retratos.push(retrato);
        for (const ouvinte of [...ouvintes]) ouvinte(retrato);
      } catch {
        // prazo sem mensagem: segue ouvindo; fechado: o laço termina
      }
    }
  })();

  function esperar(
    condicao: (r: RetratoJogo) => boolean,
    prazoMs = PRAZO_PADRAO_MS,
  ): Promise<RetratoJogo> {
    return new Promise<RetratoJogo>((resolver, rejeitar) => {
      const atual = retratos.at(-1);
      if (ehJogo(atual) && condicao(atual)) {
        resolver(atual);
        return;
      }
      const limite = setTimeout(() => {
        ouvintes.delete(ouvinte);
        rejeitar(
          new Error(
            `O observador não viu a condição esperada em ${prazoMs} ms. Último retrato: ${JSON.stringify(retratos.at(-1))}`,
          ),
        );
      }, prazoMs);
      const ouvinte = (r: Retrato) => {
        if (!ehJogo(r) || !condicao(r)) return;
        clearTimeout(limite);
        ouvintes.delete(ouvinte);
        resolver(r);
      };
      ouvintes.add(ouvinte);
    });
  }

  await esperar(() => true);

  return {
    retrato() {
      const atual = retratos.at(-1);
      if (!ehJogo(atual)) {
        throw new Error(`O observador não está num retrato jogo: ${JSON.stringify(atual)}`);
      }
      return atual;
    },
    esperar,
    retratosDesde: (marca) => retratos.slice(marca).filter(ehJogo),
    marca: () => retratos.length,
    fechar() {
      cliente.fechar();
    },
  };
}

import { exigirSorteio } from "./consultas.ts";

/** Tempos em milissegundos. */
export type ConfigJogo = {
  amareloMinMs: number;
  amareloMaxMs: number;
  limiteVerdeMs: number;
  folgaRodadaMs: number;
};

/** Congelado: nenhum jogo nem o schema das mensagens pode mudar o padrão dos outros. */
export const CONFIG_JOGO_PADRAO: Readonly<ConfigJogo> = Object.freeze({
  amareloMinMs: 1500,
  amareloMaxMs: 3500,
  limiteVerdeMs: 10000,
  folgaRodadaMs: 3000,
});

/** `sorteio` é um número em [0,1) que vem de fora; fora disso lança `Error`. */
export function duracaoAmarelo(sorteio: number, cfg: Readonly<ConfigJogo>): number {
  const s = exigirSorteio(sorteio, "sorteio");
  return Math.round(cfg.amareloMinMs + s * (cfg.amareloMaxMs - cfg.amareloMinMs));
}

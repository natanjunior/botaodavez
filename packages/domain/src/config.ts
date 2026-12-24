/** Tempos em milissegundos. */
export type ConfigJogo = {
  amareloMinMs: number;
  amareloMaxMs: number;
  limiteVerdeMs: number;
  folgaRodadaMs: number;
};

export const CONFIG_JOGO_PADRAO: ConfigJogo = {
  amareloMinMs: 1500,
  amareloMaxMs: 3500,
  limiteVerdeMs: 10000,
  folgaRodadaMs: 3000,
};

/** `sorteio` é um número em [0,1) que vem de fora. */
export function duracaoAmarelo(sorteio: number, cfg: ConfigJogo): number {
  return Math.round(cfg.amareloMinMs + sorteio * (cfg.amareloMaxMs - cfg.amareloMinMs));
}

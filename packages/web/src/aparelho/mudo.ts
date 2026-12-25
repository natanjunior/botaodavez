import { armazenamentoSeguro } from "./armazenamento.ts";

/** Onde a escolha de desligar o som mora no aparelho: `"1"` desligado, `"0"` ligado. */
const CHAVE = "bdv:mudo";

/** `true` = som desligado. Sem nada guardado, o som vem ligado (D-61). */
export function lerMudo(armazenamento: Storage = armazenamentoSeguro()): boolean {
  return armazenamento.getItem(CHAVE) === "1";
}

export function guardarMudo(mudo: boolean, armazenamento: Storage = armazenamentoSeguro()): void {
  armazenamento.setItem(CHAVE, mudo ? "1" : "0");
}

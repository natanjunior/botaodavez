/**
 * O que a página fez e o e2e não enxerga pela tela. Só existe quando o teste a cria antes de a
 * página carregar (D-68): em produção nada é criado. Nunca recebe token, nome nem tempo.
 */
export type Sonda = {
  /** Cada som tocado, em ordem. */
  sons: string[];
  /** O estado do áudio no instante de cada som, no mesmo índice de `sons` (o `tocar` cria se faltar). */
  audio?: ("liberado" | "bloqueado")[];
  travaTela: "ativa" | "solta";
  /** Quantas vezes o confete começou. */
  confetes: number;
  /** Quantos `responder` a página tentou mandar (o toque e cada reenvio). */
  respostas: number;
  /** Encurta a pausa da revelação no e2e. */
  pausaRevelacaoMs?: number;
};

declare global {
  interface Window {
    __bdvSonda?: Sonda;
  }
}

/** A sonda que o teste criou com `addInitScript` (`window.__bdvSonda`); senão `undefined`. */
export function lerSonda(): Sonda | undefined {
  return window.__bdvSonda;
}

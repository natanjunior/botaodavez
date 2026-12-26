import { useSyncExternalStore } from "react";

function assinar(f: () => void): () => void {
  window.addEventListener("online", f);
  window.addEventListener("offline", f);
  return () => {
    window.removeEventListener("online", f);
    window.removeEventListener("offline", f);
  };
}

function lerOnline(): boolean {
  return navigator.onLine;
}

/**
 * O que o navegador diz da rede: `navigator.onLine`, redesenhando nos eventos `online` e
 * `offline`. `false` é certeza de que não há rede; `true` só diz que há alguma interface ligada
 * (por isso a T11 também conta o prazo sem retrato, spec E6 §6.6).
 */
export function useOnline(): boolean {
  return useSyncExternalStore(assinar, lerOnline, () => true);
}

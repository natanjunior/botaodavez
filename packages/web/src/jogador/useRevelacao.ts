import { useEffect, useRef, useState } from "react";
import { lerSonda } from "../aparelho/sonda.ts";
import type { MemoriaJogo } from "./memoriaDaPagina.ts";

/** A pausa da revelação (D-57); a constante sai do `ModuloResultado.tsx` para cá (ele a reexporta). A sonda do e2e pode encurtar. */
export const PAUSA_REVELACAO_MS = 1500;

/**
 * A pausa da revelação (D-57): começa uma vez por rodada, sobrevive à remontagem, e `aoRevelar`
 * roda uma vez só. O início mora na memória da página (`inicioRevelacao`), não no componente: um
 * retrato novo ou uma remontagem no meio dela não a reinicia.
 */
export function useRevelacao(p: {
  memoria: MemoriaJogo;
  rodadaId: string;
  /** Vale a pausa (viu a rodada em andamento nesta conexão) e não é a parada. */
  comPausa: boolean;
  /** Só na primeira vez que a pausa começa (o rufar do telão). */
  aoComecar?: () => void;
  /**
   * **Só** depois de uma pausa de verdade (`comPausa`); uma vez por rodada (`memoria.reveladas`).
   * Sem pausa, nunca roda: os efeitos (som, confete) são só para quem viu ao vivo (D-57, D-72).
   */
  aoRevelar: () => void;
}): { emPausa: boolean } {
  const { memoria, rodadaId, comPausa } = p;
  // o timer lê os callbacks do fim da pausa, não os da montagem
  const atual = useRef(p);
  atual.current = p;
  // só para redesenhar quando a pausa acaba: o estado de verdade é o `memoria.reveladas`
  const [, setRevelou] = useState(0);
  const emPausa = comPausa && !memoria.reveladas.has(rodadaId);

  useEffect(() => {
    if (!emPausa) return;
    const pausa = lerSonda()?.pausaRevelacaoMs ?? PAUSA_REVELACAO_MS;
    let inicio = memoria.inicioRevelacao.get(rodadaId);
    if (inicio === undefined) {
      inicio = performance.now();
      memoria.inicioRevelacao.set(rodadaId, inicio);
      atual.current.aoComecar?.();
    }
    const restante = Math.max(0, inicio + pausa - performance.now());
    const espera = setTimeout(() => {
      setRevelou((n) => n + 1);
      if (memoria.reveladas.has(rodadaId)) return;
      // antes do som e do confete: nada se repete numa remontagem
      memoria.reveladas.add(rodadaId);
      atual.current.aoRevelar();
    }, restante);
    return () => clearTimeout(espera);
  }, [emPausa, memoria, rodadaId]);

  return { emPausa };
}

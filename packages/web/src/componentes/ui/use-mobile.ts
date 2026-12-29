import { useEffect, useState } from "react";

/**
 * Abaixo de 64rem a sidebar vira o painel lateral (spec R1 §7.5). Em `rem`, e não em px, para
 * acompanhar a letra do navegador; entre 768 e 1024 px o limite de 768 do gerado deixaria as três
 * colunas da mesa espremidas.
 */
const CONSULTA = "(max-width: 64rem)";

/** O jsdom não tem `matchMedia`: lá, a mesa fica no modo largo. */
const consultar = () => window.matchMedia?.(CONSULTA);

export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(() => consultar()?.matches ?? false);

  useEffect(() => {
    const consulta = consultar();
    if (!consulta) return;
    const mudou = () => setIsMobile(consulta.matches);
    consulta.addEventListener("change", mudou);
    mudou();
    return () => consulta.removeEventListener("change", mudou);
  }, []);

  return isMobile;
}

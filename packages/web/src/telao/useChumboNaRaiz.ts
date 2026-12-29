import { useEffect } from "react";

/** O chumbo do `tokens.css`, o mesmo do `theme-color` escuro do `index.html`. */
const CHUMBO = "#2c2e32";

/**
 * O telão é chumbo sempre (DT-17), na raiz: a versão para navegador antigo resolve o tom uma vez
 * só, no `<html>`, e o `body` seguiria o tema do sistema. Ao sair da rota, tudo volta como estava.
 */
export function useChumboNaRaiz(): void {
  useEffect(() => {
    const html = document.documentElement;
    const corpoAntes = html.getAttribute("data-corpo");
    const esquemaAntes = html.style.colorScheme;
    const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    const coresAntes = metas.map((m) => m.content);
    html.setAttribute("data-corpo", "chumbo");
    html.style.colorScheme = "dark";
    for (const m of metas) m.content = CHUMBO;
    return () => {
      if (corpoAntes === null) html.removeAttribute("data-corpo");
      else html.setAttribute("data-corpo", corpoAntes);
      html.style.colorScheme = esquemaAntes;
      metas.forEach((m, i) => {
        m.content = coresAntes[i] ?? m.content;
      });
    };
  }, []);
}

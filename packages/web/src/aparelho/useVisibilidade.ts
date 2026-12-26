import { useEffect, useRef } from "react";

/**
 * Avisa quando a página some e quando volta (D-48). A volta da rede (`online`) é do `useJogo`,
 * um ouvinte só por tela (E6, M13).
 */
export function useVisibilidade(p: { aoOcultar(): void; aoMostrar(): void }): void {
  // os callbacks são lidos na hora do evento: os ouvintes não são reinstalados a cada render
  const atual = useRef(p);
  atual.current = p;

  useEffect(() => {
    const aoMudar = () => {
      if (document.visibilityState === "hidden") atual.current.aoOcultar();
      else atual.current.aoMostrar();
    };
    const aoSairDaPagina = () => atual.current.aoOcultar();
    // `persisted` é a volta do bfcache; o `pageshow` da carga chega com a conexão ainda abrindo
    const aoMostrarPagina = (e: PageTransitionEvent) => {
      if (e.persisted) atual.current.aoMostrar();
    };
    document.addEventListener("visibilitychange", aoMudar);
    window.addEventListener("pagehide", aoSairDaPagina);
    window.addEventListener("pageshow", aoMostrarPagina);
    return () => {
      document.removeEventListener("visibilitychange", aoMudar);
      window.removeEventListener("pagehide", aoSairDaPagina);
      window.removeEventListener("pageshow", aoMostrarPagina);
    };
  }, []);
}

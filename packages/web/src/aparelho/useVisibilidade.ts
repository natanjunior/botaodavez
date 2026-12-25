import { useEffect, useRef } from "react";

/** Avisa quando a página some, quando volta e quando a rede volta com ela à vista (D-48). */
export function useVisibilidade(p: {
  aoOcultar(): void;
  aoMostrar(): void;
  aoVoltarARede?: () => void;
}): void {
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
    const aoFicarEmLinha = () => {
      if (document.visibilityState === "visible") atual.current.aoVoltarARede?.();
    };
    document.addEventListener("visibilitychange", aoMudar);
    window.addEventListener("pagehide", aoSairDaPagina);
    window.addEventListener("pageshow", aoMostrarPagina);
    window.addEventListener("online", aoFicarEmLinha);
    return () => {
      document.removeEventListener("visibilitychange", aoMudar);
      window.removeEventListener("pagehide", aoSairDaPagina);
      window.removeEventListener("pageshow", aoMostrarPagina);
      window.removeEventListener("online", aoFicarEmLinha);
    };
  }, []);
}

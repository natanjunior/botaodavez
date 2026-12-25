import { useEffect } from "react";
import { lerSonda, type Sonda } from "./sonda.ts";

function anotar(estado: Sonda["travaTela"]): void {
  const sonda = lerSonda();
  if (sonda !== undefined) sonda.travaTela = estado;
}

/**
 * Mantém a tela acesa enquanto `ativo` (CEN-60). Sem suporte, ou com o pedido recusado, a página
 * segue sem trava e sem aviso.
 */
export function useWakeLock(ativo: boolean): void {
  useEffect(() => {
    if (!ativo) return;
    let vigente = true;
    let atual: WakeLockSentinel | null = null;

    const aoSoltar = () => anotar("solta");

    function largar(): void {
      const trava = atual;
      if (trava === null) return;
      atual = null;
      trava.removeEventListener("release", aoSoltar);
      trava.release().catch(() => {});
    }

    async function pedir(): Promise<void> {
      if (document.visibilityState !== "visible") return;
      try {
        const nova = await navigator.wakeLock.request("screen");
        // chegou tarde: o efeito já acabou
        if (!vigente) {
          await nova.release();
          return;
        }
        largar();
        atual = nova;
        nova.addEventListener("release", aoSoltar);
        anotar("ativa");
      } catch {
        // sem `navigator.wakeLock`, ou pedido recusado (bateria fraca, página oculta)
      }
    }

    // o navegador solta a trava ao ocultar a página: ao voltar, pede de novo
    const aoMudar = () => void pedir();
    document.addEventListener("visibilitychange", aoMudar);
    void pedir();

    return () => {
      vigente = false;
      document.removeEventListener("visibilitychange", aoMudar);
      largar();
      anotar("solta");
    };
  }, [ativo]);
}

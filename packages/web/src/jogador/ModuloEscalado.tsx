import { useLayoutEffect, useRef } from "react";
import { Bloco } from "../componentes/Bloco.tsx";
import { BotaoRodada } from "../componentes/BotaoRodada.tsx";
import { DisplayMensagem } from "../componentes/DisplayMensagem.tsx";
import { PROXIMA_RODADA, VOCE_FOI_ESCALADO } from "./textos.ts";

/** Escalado e esperando o organizador apertar "Jogar" (CEN-21). O foco vai para o botão (§6.13). */
export function ModuloEscalado() {
  // o `BotaoRodada` não repassa `ref`: o foco acha o botão pela caixa em volta
  const caixa = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    caixa.current?.querySelector<HTMLButtonElement>("button.botao-rodada")?.focus();
  }, []);
  return (
    <Bloco titulo={PROXIMA_RODADA}>
      <DisplayMensagem tom="aviso" titulo={VOCE_FOI_ESCALADO} />
      <div ref={caixa}>
        <BotaoRodada estado="espera" />
      </div>
    </Bloco>
  );
}

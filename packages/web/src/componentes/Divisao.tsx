import type { ReactNode } from "react";
import "./Divisao.css";

/** Linha fina desenhada no plástico: num Bloco ou na página, e nunca dentro de outra divisão. */
export function Divisao({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <fieldset className="divisao">
      <legend className="divisao-rotulo">{rotulo}</legend>
      {children}
    </fieldset>
  );
}

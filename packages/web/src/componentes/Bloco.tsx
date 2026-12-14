import { type ReactNode, useId } from "react";
import "./Bloco.css";

/** Placa de plástico em relevo. Uma função por bloco; `topo` recebe uma tecla ou uma luz. */
export function Bloco({
  titulo,
  topo,
  children,
}: {
  titulo: string;
  topo?: ReactNode;
  children: ReactNode;
}) {
  const idTitulo = useId();
  return (
    <section className="bloco" aria-labelledby={idTitulo}>
      <div className="bloco-topo">
        <h2 id={idTitulo} className="bloco-titulo">
          {titulo}
        </h2>
        {topo}
      </div>
      {children}
    </section>
  );
}

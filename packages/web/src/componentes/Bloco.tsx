import { type ReactNode, useId } from "react";
import "./Bloco.css";

/** Placa de plástico em relevo. Uma função por bloco; `topo` recebe uma tecla ou uma luz. */
export function Bloco({
  titulo,
  topo,
  children,
  idTitulo: idDoTitulo,
}: {
  titulo: string;
  topo?: ReactNode;
  children: ReactNode;
  /** Um id fixo no título, para quem leva o foco a ele (`focus()`); com ele, o título é focável. */
  idTitulo?: string;
}) {
  const idGerado = useId();
  const idTitulo = idDoTitulo ?? idGerado;
  return (
    <section className="bloco" aria-labelledby={idTitulo}>
      <div className="bloco-topo">
        <h2
          id={idTitulo}
          className="bloco-titulo"
          {...(idDoTitulo === undefined ? {} : { tabIndex: -1 })}
        >
          {titulo}
        </h2>
        {topo}
      </div>
      {children}
    </section>
  );
}

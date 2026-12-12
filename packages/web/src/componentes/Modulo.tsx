import { type ReactNode, useId } from "react";
import "./Modulo.css";

export function Modulo({
  titulo,
  acao,
  children,
}: {
  titulo: string;
  acao?: ReactNode;
  children: ReactNode;
}) {
  const idTitulo = useId();
  return (
    <section className="modulo" aria-labelledby={idTitulo}>
      <span className="modulo-parafuso modulo-parafuso-a" aria-hidden="true" />
      <span className="modulo-parafuso modulo-parafuso-b" aria-hidden="true" />
      <span className="modulo-parafuso modulo-parafuso-c" aria-hidden="true" />
      <span className="modulo-parafuso modulo-parafuso-d" aria-hidden="true" />
      <header className="modulo-cabeca">
        <h2 id={idTitulo} className="modulo-titulo">
          {titulo}
        </h2>
        {acao ? <div className="modulo-acao">{acao}</div> : null}
      </header>
      <div className="modulo-corpo">{children}</div>
    </section>
  );
}

import type { CSSProperties, ReactNode } from "react";
import { Segmentos } from "./Segmentos";
import "./Rotulo.css";
import "./Display.css";

const CASAS_CODIGO = 5;

/** Vidro preto com o rótulo impresso no plástico, acima dele. `largo` ocupa a linha toda. */
export function Moldura({
  rotulo,
  largo,
  children,
}: {
  rotulo?: ReactNode;
  largo?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`display${largo ? " display-largo" : ""}`}>
      {rotulo && <span className="display-rotulo rotulo-impresso">{rotulo}</span>}
      <div className="display-vidro">{children}</div>
    </div>
  );
}

function Janela({ nome, casas, children }: { nome: string; casas: number; children: ReactNode }) {
  return (
    <span
      className="display-janela"
      style={{ "--casas": casas } as CSSProperties}
      role="img"
      aria-label={nome}
    >
      {children}
    </span>
  );
}

export function DisplayNumero({
  valor,
  casas,
  rotulo,
}: {
  valor: string;
  casas: number;
  rotulo: string;
}) {
  return (
    <Moldura rotulo={<span aria-hidden="true">{rotulo}</span>}>
      <Janela nome={`${rotulo}: ${valor || "vazio"}`} casas={casas}>
        <Segmentos valor={valor} casas={casas} />
      </Janela>
    </Moldura>
  );
}

/** `semLegivel`: só o rótulo CÓDIGO, sem o código repetido em letra comum (a mesa, D-100d). */
export function DisplayCodigo({
  codigo,
  semLegivel = false,
}: {
  codigo: string;
  semLegivel?: boolean;
}) {
  return (
    <Moldura
      rotulo={
        <>
          <span aria-hidden="true">CÓDIGO</span>
          {codigo && !semLegivel && (
            <span className="codigo-legivel" aria-hidden="true">
              {codigo}
            </span>
          )}
        </>
      }
    >
      <Janela nome={`Código do jogo: ${[...codigo].join(" ") || "vazio"}`} casas={CASAS_CODIGO}>
        <Segmentos tipo="codigo" valor={codigo} casas={CASAS_CODIGO} />
      </Janela>
    </Moldura>
  );
}

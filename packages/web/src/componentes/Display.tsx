import type { CSSProperties, ReactNode } from "react";
import { Segmentos } from "./Segmentos";
import "./Display.css";

/** "fora": impresso no plástico, acima do vidro. "dentro": em preto, numa faixa acesa. */
export type LugarRotulo = "fora" | "dentro";

const CASAS_CODIGO = 5;

/** Vidro preto com o rótulo fora ou dentro. `largo` ocupa a linha toda. */
export function Moldura({
  faixa,
  lugarRotulo = "fora",
  largo,
  children,
}: {
  faixa?: ReactNode;
  lugarRotulo?: LugarRotulo;
  largo?: boolean;
  children: ReactNode;
}) {
  const rotulo = faixa ? <span className="display-rotulo">{faixa}</span> : null;
  return (
    <div className={`display display-${lugarRotulo}${largo ? " display-largo" : ""}`}>
      {lugarRotulo === "fora" && rotulo}
      <div className="display-vidro">
        {lugarRotulo === "dentro" && rotulo}
        {children}
      </div>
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
  lugarRotulo = "fora",
}: {
  valor: string;
  casas: number;
  rotulo: string;
  lugarRotulo?: LugarRotulo;
}) {
  return (
    <Moldura lugarRotulo={lugarRotulo} faixa={<span aria-hidden="true">{rotulo}</span>}>
      <Janela nome={`${rotulo}: ${valor || "vazio"}`} casas={casas}>
        <Segmentos valor={valor} casas={casas} />
      </Janela>
    </Moldura>
  );
}

export function DisplayCodigo({
  codigo,
  lugarRotulo = "fora",
}: {
  codigo: string;
  lugarRotulo?: LugarRotulo;
}) {
  return (
    <Moldura
      lugarRotulo={lugarRotulo}
      faixa={
        <>
          <span aria-hidden="true">CÓDIGO</span>
          {codigo && (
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

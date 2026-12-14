import type { ReactNode } from "react";
import { Segmentos } from "./Segmentos";
import "./Display.css";

/** "fora": impresso no plástico, acima do vidro. "dentro": em preto, numa faixa acesa. */
export type LugarRotulo = "fora" | "dentro";

const CASAS_CODIGO = 5;

function Moldura({
  nome,
  faixa,
  lugarRotulo,
  children,
}: {
  nome: string;
  faixa: ReactNode;
  lugarRotulo: LugarRotulo;
  children: ReactNode;
}) {
  const rotulo = <span className="display-rotulo">{faixa}</span>;
  return (
    <div className={`display display-${lugarRotulo}`}>
      {lugarRotulo === "fora" && rotulo}
      <div className="display-vidro">
        {lugarRotulo === "dentro" && rotulo}
        <span className="display-janela" role="img" aria-label={nome}>
          {children}
        </span>
      </div>
    </div>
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
    <Moldura
      nome={`${rotulo}: ${valor || "vazio"}`}
      lugarRotulo={lugarRotulo}
      faixa={<span aria-hidden="true">{rotulo}</span>}
    >
      <Segmentos valor={valor} casas={casas} />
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
      nome={`Código do jogo: ${[...codigo].join(" ") || "vazio"}`}
      lugarRotulo={lugarRotulo}
      faixa={
        <>
          <span aria-hidden="true">CÓDIGO</span>
          {codigo && <span className="codigo-legivel">{codigo}</span>}
        </>
      }
    >
      <Segmentos tipo="codigo" valor={codigo} casas={CASAS_CODIGO} />
    </Moldura>
  );
}

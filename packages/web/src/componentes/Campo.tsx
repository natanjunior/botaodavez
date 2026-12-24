import { type ReactNode, useId } from "react";
import { Icone } from "./Icone";
import "./Rotulo.css";
import "./Campo.css";

export type LigacaoCampo = {
  id: string;
  "aria-invalid": true | undefined;
  "aria-describedby": string | undefined;
};

/** Rótulo acima e ajuda ou erro abaixo, já ligados ao campo. Com erro, a ajuda dá lugar a ele. */
export function Campo({
  id,
  rotulo,
  ajuda,
  erro,
  descricao,
  children,
}: {
  id?: string | undefined;
  rotulo: string;
  ajuda?: string | undefined;
  erro?: string | undefined;
  /** Ids que já descreviam o campo, vindos de quem usa. */
  descricao?: string | undefined;
  children: (ligacao: LigacaoCampo) => ReactNode;
}) {
  const proprio = useId();
  const idCampo = id ?? proprio;
  const idAviso = `${proprio}-aviso`;
  const aviso = erro || ajuda;
  return (
    <div className="campo">
      <label className="campo-rotulo rotulo-impresso" htmlFor={idCampo}>
        {rotulo}
      </label>
      {children({
        id: idCampo,
        "aria-invalid": erro ? true : undefined,
        "aria-describedby": [descricao, aviso && idAviso].filter(Boolean).join(" ") || undefined,
      })}
      {/* Existe sempre, mesmo vazio: só assim o erro que chega depois é anunciado. */}
      <p
        id={idAviso}
        className={`campo-aviso${erro ? " campo-aviso-erro" : ""}`}
        aria-live="polite"
      >
        {erro ? <Icone nome="alerta" /> : null}
        {aviso ? <span>{aviso}</span> : null}
      </p>
    </div>
  );
}

import type { ReactNode } from "react";
import { Tecla } from "@/componentes/Tecla";
import type { Marca } from "./revisao";

/** Id, título e descrição, na ordem em que aparecem na página. */
export const SECOES = [
  [
    "material",
    "Material",
    "O mesmo plástico em dois tons de bege, para o tema claro, e em chumbo, para o escuro.",
  ],
] as const satisfies readonly (readonly [id: string, titulo: string, descricao: string])[];
export type IdSecao = (typeof SECOES)[number][0];

/** Tecla de marcar: a marcada fica afundada, colorida e com um visto. */
export function TeclaMarcar({
  marcada,
  cor = "verde",
  rotulo,
  children,
  onMarcar,
}: {
  marcada: boolean;
  cor?: "verde" | "amarelo";
  rotulo?: string;
  children: ReactNode;
  onMarcar: () => void;
}) {
  return (
    <Tecla
      className={`vt-marcar${marcada ? ` vt-marcada vt-marcada-${cor}` : ""}`}
      aria-pressed={marcada}
      aria-label={rotulo}
      onClick={onMarcar}
    >
      {marcada ? (
        <svg className="vt-visto" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      ) : (
        <span className="vt-soquete" aria-hidden="true" />
      )}
      {children}
    </Tecla>
  );
}

export function Secao({
  id,
  marca,
  onMarca,
  children,
}: {
  id: IdSecao;
  marca: Marca;
  onMarca: (mudanca: Partial<Marca>) => void;
  children: ReactNode;
}) {
  const [, titulo, descricao] = SECOES.find(([secao]) => secao === id) ?? ["", id, ""];
  return (
    <section id={id} className="vt-bloco" aria-labelledby={`${id}-titulo`}>
      <h2 id={`${id}-titulo`}>{titulo}</h2>
      <p className="vt-descricao">{descricao}</p>
      <div className="vt-palco">{children}</div>
      {/* biome-ignore lint/a11y/useSemanticElements: fieldset traz borda e largura mínima próprias */}
      <div className="vt-revisao" role="group" aria-label={`Revisão: ${titulo}`}>
        <TeclaMarcar marcada={marca.v === "ok"} onMarcar={() => onMarca({ v: "ok" })}>
          Aprovo
        </TeclaMarcar>
        <TeclaMarcar
          marcada={marca.v === "adj"}
          cor="amarelo"
          onMarcar={() => onMarca({ v: "adj" })}
        >
          Ajustar
        </TeclaMarcar>
        <label className="vt-comentario">
          <span>Comentário</span>
          <textarea
            rows={1}
            value={marca.nota}
            onChange={(evento) => onMarca({ nota: evento.target.value })}
          />
        </label>
      </div>
    </section>
  );
}

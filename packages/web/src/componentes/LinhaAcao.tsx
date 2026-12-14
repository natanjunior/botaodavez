import type { CSSProperties, ReactNode } from "react";
import { ConteudoItem, classesItem, type ItemLista } from "./DisplayLista";
import { Segmentos } from "./Segmentos";
import "./LinhaAcao.css";

type UmaInformacao = { numero: string; casas: number; rotulo: string };

/**
 * A primeira coluna é a do display. Com mais de uma depois dela, cada peça de `acoes` cai na sua,
 * na ordem; com uma só, as teclas ficam juntas embaixo dela.
 */
export function ListaAcoes({
  rotulo,
  colunas = [],
  children,
}: {
  rotulo: string;
  colunas?: readonly string[];
  children: ReactNode;
}) {
  const [doDisplay, ...dasTeclas] = colunas;
  const tabular = dasTeclas.length > 1;
  return (
    <div className="lista-acoes">
      <div
        className={`acoes-grade${tabular ? " acoes-tabular" : ""}`}
        style={{ "--teclas": Math.max(1, dasTeclas.length) } as CSSProperties}
      >
        {doDisplay && (
          <div className="acoes-colunas" aria-hidden="true">
            <span>{doDisplay}</span>
            <div className="linha-teclas">
              {dasTeclas.map((coluna) => (
                <span key={coluna}>{coluna}</span>
              ))}
            </div>
          </div>
        )}
        <ul className="acoes-linhas" aria-label={rotulo}>
          {children}
        </ul>
      </div>
    </div>
  );
}

/** Usar dentro de <ListaAcoes>, que define as colunas. */
export function LinhaAcao({ item, acoes }: { item: ItemLista | UmaInformacao; acoes: ReactNode }) {
  return (
    <li className="linha-acao">
      {"numero" in item ? (
        <div className="linha-numero">
          <span className="display-vidro">
            <span className="display-janela">
              <Segmentos valor={item.numero} casas={item.casas} />
            </span>
          </span>
          {/* O espaço separa os dois na leitura: "7 Pontos da Ana". */}
          <span className="sr-only">{item.numero || "vazio"}</span>{" "}
          <span className="linha-rotulo">{item.rotulo}</span>
        </div>
      ) : (
        <div className={classesItem("display-vidro linha-vidro", item)}>
          <ConteudoItem item={item} />
        </div>
      )}
      <div className="linha-teclas">{acoes}</div>
    </li>
  );
}

import type { CSSProperties, ReactNode } from "react";
import { ConteudoItem, classesItem, type ItemLista } from "./DisplayLista";
import { Segmentos } from "./Segmentos";
import "./Rotulo.css";
import "./LinhaAcao.css";

type UmaInformacao = {
  numero: string;
  casas: number;
  rotulo: string;
  /** O que o número conta ("Pontos"): impresso no topo da coluna, aqui só para o leitor de tela. */
  unidade?: string;
};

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
          <div className="acoes-colunas rotulo-impresso" aria-hidden="true">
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
          <span className="linha-rotulo" aria-hidden="true">
            {item.rotulo}
          </span>
          {/* Lido uma vez e anunciado ao mudar, já com o nome: sozinho, o número não diz de quem é. */}
          <span className="sr-only" aria-live="polite">
            {`${item.rotulo}${item.unidade ? `, ${item.unidade}` : ""}: ${item.numero || "vazio"}`}
          </span>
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

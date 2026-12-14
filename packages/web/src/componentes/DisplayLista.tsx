import { type CSSProperties, useId } from "react";
import { Avatar } from "./avatar/Avatar";
import type { DadosAvatar } from "./avatar/estilos";
import { type LugarRotulo, Moldura } from "./Display";
import { ValorSegmentos } from "./Segmentos";
import { Sinal, TEXTO_SINAL, type TipoSinal } from "./Sinal";
import "./DisplayLista.css";

export type ItemLista = {
  id: string;
  nome: string;
  avatar?: DadosAvatar;
  posicao?: string;
  sinal?: TipoSinal;
  detalhe?: string;
  /** Número, com vírgula: sai em segmentos. */
  valor?: string;
  destaque?: boolean;
  apagado?: boolean;
};

const AVATAR_PEQUENO = 32;
/** Até aqui, a tela larga aumenta as linhas; acima, divide em colunas. */
const POUCOS = 6;

function classes(base: string, { destaque, apagado }: ItemLista): string {
  return `${base}${destaque ? " lista-destaque" : ""}${apagado ? " lista-apagada" : ""}`;
}

/** O conteúdo de uma linha; quem usa põe a `li`. */
export function ConteudoItem({ item }: { item: ItemLista }) {
  const { nome, avatar, posicao, sinal, detalhe, valor } = item;
  return (
    <div className="display-item">
      {posicao && <span className="lista-posicao">{posicao}</span>}
      {avatar && (
        <span className="lista-avatar">
          <Avatar dados={avatar} tamanho={AVATAR_PEQUENO} />
        </span>
      )}
      <span className="lista-nome" title={nome}>
        {nome}
      </span>
      {(sinal || detalhe) && (
        <span className="lista-apoio">
          {sinal && <Sinal tipo={sinal} comTexto />}
          {detalhe && <span className="lista-detalhe">{detalhe}</span>}
        </span>
      )}
      {valor && (
        <span className="lista-valor">
          <ValorSegmentos valor={valor} />
        </span>
      )}
    </div>
  );
}

/** Só avatar e sinal; nome e estado ficam para o leitor de tela. */
function ConteudoCompacto({ item }: { item: ItemLista }) {
  const { nome, avatar, sinal } = item;
  return (
    <>
      <span className="lista-figura" aria-hidden="true">
        {avatar ? (
          <Avatar dados={avatar} tamanho={AVATAR_PEQUENO} />
        ) : (
          <span className="lista-inicial">{[...nome][0]}</span>
        )}
        {sinal && <Sinal tipo={sinal} />}
      </span>
      <span className="sr-only">{sinal ? `${nome}, ${TEXTO_SINAL[sinal]}` : nome}</span>
    </>
  );
}

function Carregando() {
  return (
    <div className="lista-carregando">
      {["a", "b"].map((linha) => (
        <span key={linha} className="lista-fantasma" aria-hidden="true" />
      ))}
      <p className="lista-frase">Carregando…</p>
    </div>
  );
}

export function DisplayLista({
  rotulo,
  itens,
  modo = "linhas",
  vazio,
  carregando = false,
  lugarRotulo = "fora",
}: {
  rotulo: string;
  itens: readonly ItemLista[];
  modo?: "linhas" | "compacto";
  vazio: string;
  carregando?: boolean;
  lugarRotulo?: LugarRotulo;
}) {
  const idRotulo = useId();
  const compacto = modo === "compacto";
  const tamanho = itens.length > POUCOS ? "lista-muitos" : "lista-poucos";
  // Em colunas a ordem desce e depois passa para a coluna ao lado, como num placar.
  const linhas = {
    "--linhas-em-2": Math.ceil(itens.length / 2),
    "--linhas-em-3": Math.ceil(itens.length / 3),
  } as CSSProperties;
  return (
    <Moldura largo lugarRotulo={lugarRotulo} faixa={<span id={idRotulo}>{rotulo}</span>}>
      <div className="lista-caixa" aria-busy={carregando}>
        {itens.length > 0 && (
          <ul
            className={compacto ? "lista lista-compacta" : `lista lista-linhas ${tamanho}`}
            style={compacto ? undefined : linhas}
            aria-labelledby={idRotulo}
          >
            {itens.map((item) => (
              <li
                key={item.id}
                className={classes(compacto ? "lista-ponto" : "lista-linha", item)}
                title={compacto ? item.nome : undefined}
              >
                {compacto ? <ConteudoCompacto item={item} /> : <ConteudoItem item={item} />}
              </li>
            ))}
          </ul>
        )}
        {carregando && <Carregando />}
        {!carregando && itens.length === 0 && <p className="lista-frase">{vazio}</p>}
      </div>
    </Moldura>
  );
}

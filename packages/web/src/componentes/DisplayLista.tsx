import type { CSSProperties } from "react";
import { Avatar } from "./avatar/Avatar";
import type { DadosAvatar } from "./avatar/estilos";
import { Moldura } from "./Display";
import { ValorSegmentos } from "./Segmentos";
import { Sinal, TEXTO_SINAL, type TipoSinal } from "./Sinal";
import "./DisplayLista.css";

export type ItemLista = {
  id: string;
  nome: string;
  avatar?: DadosAvatar;
  posicao?: string;
  sinal?: TipoSinal;
  /** O sinal vai para o fim da linha, no lugar dos valores, e não para baixo do nome. */
  sinalNoFim?: boolean;
  detalhe?: string;
  /** Número, com vírgula: sai em segmentos. */
  valor?: string;
  /** Vários números no lugar do valor, cada um com o que ele conta embaixo (PLACAR da mesa). */
  valores?: readonly { valor: string; unidade: string }[];
  destaque?: boolean;
  /** Quem tem mais vitórias; a cor é de quem usa. */
  dourado?: boolean;
  apagado?: boolean;
};

const AVATAR_PEQUENO = 32;
/** Até aqui, a tela larga aumenta as linhas; acima, divide em colunas. */
const POUCOS = 6;

/** Destaque e apagado valem em qualquer vidro com um item dentro. */
export function classesItem(base: string, { destaque, dourado, apagado }: ItemLista): string {
  return `${base}${destaque ? " lista-destaque" : ""}${dourado ? " lista-dourada" : ""}${apagado ? " lista-apagada" : ""}`;
}

/** O conteúdo de uma linha; quem usa põe a `li`. */
export function ConteudoItem({ item }: { item: ItemLista }) {
  const { nome, avatar, posicao, detalhe, valor } = item;
  const sinal = item.sinalNoFim ? undefined : item.sinal;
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
          {detalhe && (
            <span className="lista-detalhe" title={detalhe}>
              {detalhe}
            </span>
          )}
        </span>
      )}
      {valor && (
        <span className="lista-valor">
          <ValorSegmentos valor={valor} />
        </span>
      )}
      {item.valores && (
        <span className="lista-valor lista-medidas">
          {item.valores.map(({ valor: medida, unidade }) => (
            <span key={unidade} className="lista-medida">
              {/* segmentos só para o número com vírgula; a contagem é texto comum */}
              {medida.includes(",") ? (
                <ValorSegmentos valor={medida} />
              ) : (
                <span className="lista-numero">{medida}</span>
              )}
              <span className="lista-unidade">{unidade}</span>
            </span>
          ))}
        </span>
      )}
      {item.sinalNoFim && item.sinal && (
        <span className="lista-valor lista-estado">
          <Sinal tipo={item.sinal} comTexto />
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
      <span className="lista-figura" title={nome} aria-hidden="true">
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

export function DisplayLista({
  rotulo,
  itens,
  modo = "linhas",
  vazio,
  carregando = false,
  colunas = 1,
  semRotulo = false,
}: {
  rotulo: string;
  itens: readonly ItemLista[];
  modo?: "linhas" | "compacto";
  vazio: string;
  carregando?: boolean;
  /** Colunas fixas, para o telão com muita gente (spec §7.6); 1 deixa a largura decidir. */
  colunas?: 1 | 2 | 3;
  /** Quando quem envolve já imprime o título; a lista continua com o nome dele. */
  semRotulo?: boolean;
}) {
  const compacto = modo === "compacto";
  const temItens = itens.length > 0;
  const tamanho = itens.length > POUCOS ? "lista-muitos" : "lista-poucos";
  const detalhe = itens.some((item) => item.detalhe) ? " lista-com-detalhe" : "";
  // Em colunas a ordem desce e depois passa para a coluna ao lado, como num placar.
  const linhas = {
    "--linhas-em-2": Math.ceil(itens.length / 2),
    "--linhas-em-3": Math.ceil(itens.length / 3),
  } as CSSProperties;
  // Com itens, o nome da lista já diz o rótulo: impresso, ele seria lido de novo.
  const rotuloImpresso = <span aria-hidden={temItens || undefined}>{rotulo}</span>;
  return (
    <Moldura largo rotulo={semRotulo ? undefined : rotuloImpresso}>
      <div className="lista-caixa">
        <div aria-busy={carregando}>
          {temItens && (
            <ul
              className={
                compacto ? "lista lista-compacta" : `lista lista-linhas ${tamanho}${detalhe}`
              }
              style={compacto ? undefined : linhas}
              data-colunas={compacto || colunas === 1 ? undefined : colunas}
              aria-label={rotulo}
            >
              {itens.map((item) => (
                <li
                  key={item.id}
                  className={classesItem(compacto ? "lista-ponto" : "lista-linha", item)}
                >
                  {compacto ? <ConteudoCompacto item={item} /> : <ConteudoItem item={item} />}
                </li>
              ))}
            </ul>
          )}
          {carregando && (
            <>
              <span className="lista-fantasma" aria-hidden="true" />
              <span className="lista-fantasma" aria-hidden="true" />
            </>
          )}
          {!carregando && !temItens && <p className="lista-frase">{vazio}</p>}
        </div>
        {/* Sempre na tela e fora do aria-busy: só assim a troca do texto é anunciada. */}
        <p role="status" className={carregando ? "lista-frase" : undefined}>
          {carregando && "Carregando…"}
        </p>
      </div>
    </Moldura>
  );
}

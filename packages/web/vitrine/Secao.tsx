import type { ReactNode } from "react";
import { Icone } from "@/componentes/Icone";
import { Tecla } from "@/componentes/Tecla";
import type { Marca } from "./revisao";

/** Id, título e descrição, na ordem em que aparecem na página. */
export const SECOES = [
  [
    "botao",
    "Botão da rodada",
    "Quatro jeitos para o botão mais importante do jogo. Jogue uma rodada em cada um, veja os oito estados e escolha uma letra.",
  ],
  [
    "bege",
    "Bege do tema claro",
    "As mesmas peças nos dois tons, em qualquer tema da página. Compare e escolha um.",
  ],
  [
    "rotulo",
    "Rótulo do display",
    "Impresso no plástico, fora do vidro, ou em preto numa faixa acesa, dentro dele. Compare e escolha um.",
  ],
  [
    "material",
    "Material",
    "O mesmo plástico em dois tons de bege, para o tema claro, e em chumbo, para o escuro.",
  ],
  [
    "teclas",
    "Teclas",
    "Plástico com recorte preto em volta. Aperte cada uma: a tampa afunda e o recorte fica parado.",
  ],
  [
    "entradas",
    "Preencher e escolher",
    "Onde se digita é um rebaixo claro. Teste à vontade: toque, digite, cole e use as setas.",
  ],
  [
    "estrutura",
    "Estrutura",
    "Bloco, divisão, aviso e luz: o que organiza as outras peças e diz como estão as coisas.",
  ],
  [
    "displays",
    "Displays e QR code",
    "Só para ler, nada aqui se toca. Sem valor, ficam só os segmentos apagados.",
  ],
  [
    "leitura",
    "Listas e mensagens",
    "Displays maiores, também só para ler. Cada informação tem seu lugar e acende com ícone e texto.",
  ],
  [
    "montagem",
    "Linha com ação e confirmação",
    "As peças montadas: o display diz quem é, e as teclas no fim da linha agem sobre ele. Toque na lixeira e em Apagar jogo para ver as janelas.",
  ],
  ["encaixes", "Exemplos de encaixe", "Não são telas: mostram que as peças combinam."],
] as const satisfies readonly (readonly [id: string, titulo: string, descricao: string])[];
export type IdSecao = (typeof SECOES)[number][0];

/** A seção que compara opções usa isto; as outras ignoram. */
export type PropsConteudo = {
  escolha: readonly string[];
  onEscolher: (escolha: string[]) => void;
};

/** Tecla de marcar: a marcada fica afundada e troca o círculo vazio pelo ícone. */
export function TeclaMarcar({
  marcada,
  icone = "certo",
  rotulo,
  children,
  onMarcar,
}: {
  marcada: boolean;
  icone?: "certo" | "alerta";
  rotulo?: string;
  children: ReactNode;
  onMarcar: () => void;
}) {
  return (
    <Tecla
      altura="p"
      cor="branca"
      pressionada={marcada}
      aria-pressed={marcada}
      aria-label={rotulo}
      onClick={onMarcar}
    >
      {marcada ? <Icone nome={icone} /> : <span className="vt-soquete" aria-hidden="true" />}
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
          icone="alerta"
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

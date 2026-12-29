import type { Retrato } from "@bdv/domain";
import { DisplayCodigo } from "../componentes/Display.tsx";
import { DisplayLista, type ItemLista } from "../componentes/DisplayLista.tsx";
import { QrCode } from "../componentes/QrCode.tsx";
import { enderecoVisivel } from "../conexao/endereco.ts";
import { emSegundos } from "../jogador/formato.ts";
import { JOGADORES, SEM_JOGADORES, SEM_VENCEDOR_AINDA } from "../jogador/textos.ts";
import { juntarNomes } from "../organizador/formato.ts";
import { APONTE_A_CAMERA, entreEm, qrPara, ULTIMO_VENCEDOR, ULTIMOS_VENCEDORES } from "./textos.ts";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

/** A letra da lista pela quantidade de gente (o `telao.css` tem a tabela). */
export type FaixaLista = "ate6" | "ate12" | "ate24" | "mais";

export function faixaDaLista(n: number): FaixaLista {
  if (n <= 6) return "ate6";
  if (n <= 12) return "ate12";
  if (n <= 24) return "ate24";
  return "mais";
}

/**
 * Nomes sempre (DT-07): até 6, uma coluna; até 16, duas; acima, três. No máximo 8 linhas por
 * coluna até 24 jogadores: 12 linhas não cabem em 1280×720 com o último vencedor embaixo.
 */
export function colunasDaLista(n: number): 1 | 2 | 3 {
  if (n > 16) return 3;
  if (n > 6) return 2;
  return 1;
}

/** A lista do telão: sem o modo compacto, com a letra e as colunas pela quantidade. */
export function ListaDoTelao({
  rotulo,
  itens,
  vazio,
}: {
  rotulo: string;
  itens: readonly ItemLista[];
  vazio: string;
}) {
  const colunas = colunasDaLista(itens.length);
  return (
    <div
      className={`telao-lista${colunas > 1 ? " telao-colunas" : ""}`}
      data-faixa={faixaDaLista(itens.length)}
    >
      <DisplayLista rotulo={rotulo} itens={itens} vazio={vazio} colunas={colunas} />
    </div>
  );
}

/** O QR é desenhado neste tamanho e o CSS o ajusta à altura da tela. */
const TAMANHO_QR = 320;

/** O último vencedor numa linha só: "Ana · 0,312" ou, dividido, "Ana e Pedro · 0,287". */
function ultimoVencedor(r: RetratoJogo): ItemLista[] {
  const vencedores = r.ultimosVencedores;
  const primeiro = vencedores[0];
  if (primeiro === undefined) return [];
  return [
    {
      id: vencedores.map((v) => v.participacaoId).join(" "),
      nome: juntarNomes(vencedores.map((v) => v.nome)),
      ...(vencedores.length === 1 ? { avatar: primeiro.avatar } : {}),
      valor: emSegundos(primeiro.ms),
    },
  ];
}

/**
 * O telão sem rodada (CEN-51): o endereço, o código e o QR dominam (o `.telao-heroi`); ao lado,
 * quem entrou, com a presença, e o último vencedor pequeno, só quando houver.
 */
export function TelaoParado({
  retrato,
  origem,
}: {
  retrato: RetratoJogo;
  /** `window.location.origin`: o link dos jogadores é `<origem>/<codigo>`. */
  origem: string;
}) {
  const link = `${origem}/${retrato.codigo}`;
  const endereco = enderecoVisivel(link);
  const jogadores: ItemLista[] = retrato.jogadores.map((j) => ({
    id: j.participacaoId,
    nome: j.nome,
    avatar: j.avatar,
    sinal: j.presenca,
  }));
  const vencedores = ultimoVencedor(retrato);
  return (
    <div className="telao-parado">
      <div className="telao-entrada telao-heroi">
        <DisplayCodigo codigo={retrato.codigo} />
        <QrCode valor={link} rotulo={qrPara(endereco)} tamanho={TAMANHO_QR} />
        <p className="telao-link">{entreEm(endereco)}</p>
        {jogadores.length === 0 && <p className="telao-camera">{APONTE_A_CAMERA}</p>}
      </div>
      <div className="telao-lado">
        <ListaDoTelao rotulo={JOGADORES} itens={jogadores} vazio={SEM_JOGADORES} />
        {vencedores.length > 0 && (
          <div className="telao-apoio">
            <DisplayLista
              rotulo={retrato.ultimosVencedores.length > 1 ? ULTIMOS_VENCEDORES : ULTIMO_VENCEDOR}
              itens={vencedores}
              vazio={SEM_VENCEDOR_AINDA}
            />
          </div>
        )}
      </div>
    </div>
  );
}

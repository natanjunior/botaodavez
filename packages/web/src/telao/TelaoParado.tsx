import type { Retrato } from "@bdv/domain";
import { enderecoVisivel } from "../conexao/endereco.ts";
import { DisplayCodigo } from "../componentes/Display.tsx";
import { DisplayLista, type ItemLista } from "../componentes/DisplayLista.tsx";
import { QrCode } from "../componentes/QrCode.tsx";
import { emSegundos } from "../jogador/formato.ts";
import { JOGADORES, SEM_JOGADORES, SEM_VENCEDOR_AINDA } from "../jogador/textos.ts";
import { juntarNomes } from "../organizador/formato.ts";
import { entreEm, qrPara, ULTIMO_VENCEDOR, ULTIMOS_VENCEDORES } from "./textos.ts";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

/** Até aqui os jogadores vão em linhas; acima, no modo compacto (spec §6.9). */
export const JOGADORES_EM_LINHAS = 12;

/** O QR é desenhado neste tamanho e o CSS o estica até a largura da coluna. */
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
 * O telão sem rodada (CEN-51): o QR e o código para entrar, à esquerda; os jogadores com a
 * presença e o último vencedor, à direita.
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
  const jogadores: ItemLista[] = retrato.jogadores.map((j) => ({
    id: j.participacaoId,
    nome: j.nome,
    avatar: j.avatar,
    sinal: j.presenca,
  }));
  return (
    <div className="telao-parado">
      <div className="telao-entrada">
        <QrCode valor={link} rotulo={qrPara(enderecoVisivel(link))} tamanho={TAMANHO_QR} />
        <DisplayCodigo codigo={retrato.codigo} />
        <p className="telao-link">{entreEm(enderecoVisivel(link))}</p>
      </div>
      <div className="telao-lado">
        <DisplayLista
          rotulo={JOGADORES}
          itens={jogadores}
          modo={jogadores.length > JOGADORES_EM_LINHAS ? "compacto" : "linhas"}
          vazio={SEM_JOGADORES}
        />
        <DisplayLista
          rotulo={retrato.ultimosVencedores.length > 1 ? ULTIMOS_VENCEDORES : ULTIMO_VENCEDOR}
          itens={ultimoVencedor(retrato)}
          vazio={SEM_VENCEDOR_AINDA}
        />
      </div>
    </div>
  );
}

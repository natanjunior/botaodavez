import { type ItemPlacar, posicoesDoPlacar } from "@bdv/domain";
import { Bloco } from "../componentes/Bloco.tsx";
import { DisplayLista } from "../componentes/DisplayLista.tsx";
import { emSegundos } from "../jogador/formato.ts";
import { PLACAR, posicaoN, SEM_JOGADORES, vitorias } from "../jogador/textos.ts";
import { detalheDoPlacar } from "./textos.ts";
import "./placar-fim.css";

/**
 * O PLACAR da mesa (spec §6.6): uma linha por jogador ativo, inclusive com 0 vitórias, e o melhor
 * tempo no detalhe. Vazio só sem jogadores.
 */
export function BlocoPlacar({ placar }: { placar: ItemPlacar[] }) {
  const posicoes = posicoesDoPlacar(placar);
  return (
    <Bloco titulo={PLACAR}>
      <DisplayLista
        rotulo={PLACAR}
        itens={placar.map((l, i) => ({
          id: l.participacaoId,
          nome: l.nome,
          avatar: l.avatar,
          posicao: posicaoN(posicoes[i] ?? i + 1),
          detalhe: detalheDoPlacar(
            vitorias(l.vitorias),
            l.melhorMs === null ? null : emSegundos(l.melhorMs),
          ),
        }))}
        vazio={SEM_JOGADORES}
      />
    </Bloco>
  );
}

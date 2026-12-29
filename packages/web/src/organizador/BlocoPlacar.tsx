import { type ItemPlacar, posicoesDoPlacar } from "@bdv/domain";
import { Bloco } from "../componentes/Bloco.tsx";
import { DisplayLista } from "../componentes/DisplayLista.tsx";
import { emSegundos } from "../jogador/formato.ts";
import { PLACAR, posicaoN, SEM_JOGADORES, vitorias } from "../jogador/textos.ts";
import { detalheDoPlacar, VITORIAS_MELHOR_TEMPO } from "./textos.ts";
import "./placar-fim.css";

/**
 * O PLACAR da mesa (spec §6.6, R1 §7.5): uma linha por jogador ativo, inclusive com 0 vitórias, e
 * o melhor tempo no detalhe, sob o rótulo VITÓRIAS · MELHOR TEMPO (DO-17); a posição pela D-91 só
 * depois da primeira vitória (DO-18). Vazio só sem jogadores.
 */
export function BlocoPlacar({ placar }: { placar: ItemPlacar[] }) {
  const posicoes = posicoesDoPlacar(placar);
  // Sem nenhuma vitória ainda, "1º, 1º, 1º" não diz nada: sem a coluna de posição (DO-18).
  const comPosicao = placar.some((l) => l.vitorias > 0);
  return (
    <Bloco titulo={PLACAR}>
      <DisplayLista
        rotulo={VITORIAS_MELHOR_TEMPO}
        itens={placar.map((l, i) => ({
          id: l.participacaoId,
          nome: l.nome,
          avatar: l.avatar,
          ...(comPosicao ? { posicao: posicaoN(posicoes[i] ?? i + 1) } : {}),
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

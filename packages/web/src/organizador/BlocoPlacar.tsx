import { type ItemPlacar, posicoesDoPlacar } from "@bdv/domain";
import { Bloco } from "../componentes/Bloco.tsx";
import { DisplayLista } from "../componentes/DisplayLista.tsx";
import { emSegundos } from "../jogador/formato.ts";
import { PLACAR, posicaoN, SEM_JOGADORES } from "../jogador/textos.ts";
import { MELHOR, unidadeDeVitorias } from "./textos.ts";
import "./bloco-placar.css";

/**
 * O PLACAR da mesa (R2 §6.7): uma linha por jogador ativo, inclusive com 0 vitórias; no fim da
 * linha, as vitórias e o melhor tempo. O nome de quem tem mais vitórias é dourado.
 */
export function BlocoPlacar({ placar }: { placar: ItemPlacar[] }) {
  const posicoes = posicoesDoPlacar(placar);
  const maisVitorias = Math.max(0, ...placar.map((l) => l.vitorias));
  return (
    <Bloco titulo={PLACAR}>
      <DisplayLista
        rotulo={PLACAR}
        itens={placar.map((l, i) => ({
          id: l.participacaoId,
          nome: l.nome,
          avatar: l.avatar,
          posicao: posicaoN(posicoes[i] ?? i + 1),
          valores: [
            { valor: String(l.vitorias), unidade: unidadeDeVitorias(l.vitorias) },
            ...(l.melhorMs === null ? [] : [{ valor: emSegundos(l.melhorMs), unidade: MELHOR }]),
          ],
          dourado: maisVitorias > 0 && l.vitorias === maisVitorias,
        }))}
        vazio={SEM_JOGADORES}
      />
    </Bloco>
  );
}

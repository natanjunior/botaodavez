import type { Retrato } from "@bdv/domain";
import { Bloco } from "../componentes/Bloco.tsx";
import { DisplayLista } from "../componentes/DisplayLista.tsx";
import { DisplayMensagem } from "../componentes/DisplayMensagem.tsx";
import { emSegundos } from "../jogador/formato.ts";
import { FIM_DE_JOGO, MELHOR_DA_NOITE, posicaoN, SEM_PLACAR, vitorias } from "../jogador/textos.ts";
import { VITORIAS_MELHOR_TEMPO } from "./textos.ts";
import "./placar-fim.css";

/**
 * O "FIM DE JOGO!" da mesa (CEN-54, spec §6.8): o ranking de vitórias com o melhor tempo de
 * cada um (a mesa vê todos, D-51) e o melhor tempo da noite. Nada mais é comandável; a sidebar
 * leva aos outros jogos.
 */
export function ModuloFimMesa({ retrato }: { retrato: Extract<Retrato, { tipo: "fim" }> }) {
  const melhor = retrato.melhorDaNoite;
  return (
    <Bloco titulo={retrato.nomeJogo}>
      <div className="fim-mesa">
        <DisplayMensagem tom="vitoria" titulo={FIM_DE_JOGO} />
        <DisplayLista
          rotulo={VITORIAS_MELHOR_TEMPO}
          itens={retrato.placar.map((l, i) => ({
            id: l.participacaoId,
            nome: l.nome,
            avatar: l.avatar,
            posicao: posicaoN(retrato.posicoes[i] ?? i + 1),
            detalhe: vitorias(l.vitorias),
            ...(l.melhorMs === null ? {} : { valor: emSegundos(l.melhorMs) }),
          }))}
          vazio={SEM_PLACAR}
        />
        {melhor !== null && (
          <DisplayLista
            rotulo={MELHOR_DA_NOITE}
            itens={[
              {
                id: melhor.participacaoId,
                nome: melhor.nome,
                avatar: melhor.avatar,
                valor: emSegundos(melhor.ms),
              },
            ]}
            vazio={SEM_PLACAR}
          />
        )}
      </div>
    </Bloco>
  );
}

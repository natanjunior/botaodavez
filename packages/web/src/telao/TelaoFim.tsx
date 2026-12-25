import type { Retrato } from "@bdv/domain";
import { DisplayLista } from "../componentes/DisplayLista.tsx";
import { DisplayMensagem } from "../componentes/DisplayMensagem.tsx";
import { emSegundos } from "../jogador/formato.ts";
import {
  FIM_DE_JOGO,
  MELHOR_DA_NOITE,
  PLACAR,
  posicaoN,
  SEM_PLACAR,
  vitorias,
} from "../jogador/textos.ts";

/**
 * O "FIM DE JOGO!" do telão (CEN-54): o ranking de vitórias, sem tempo, e só o melhor tempo da
 * noite (D-51). Sem teclas.
 */
export function TelaoFim({ retrato }: { retrato: Extract<Retrato, { tipo: "fim" }> }) {
  const melhor = retrato.melhorDaNoite;
  return (
    <div className="telao-palco">
      <DisplayMensagem tom="vitoria" titulo={FIM_DE_JOGO} />
      {/* Lado a lado: empilhados, o melhor da noite sai da tela em 1280×720 com o placar cheio. */}
      <div className="telao-fim">
        <DisplayLista
          rotulo={PLACAR}
          itens={retrato.placar.map((l, i) => ({
            id: l.participacaoId,
            nome: l.nome,
            avatar: l.avatar,
            posicao: posicaoN(retrato.posicoes[i] ?? i + 1),
            detalhe: vitorias(l.vitorias),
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
    </div>
  );
}

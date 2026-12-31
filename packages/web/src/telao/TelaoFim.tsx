import type { Retrato } from "@bdv/domain";
import { Avatar } from "../componentes/avatar/Avatar.tsx";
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
import { juntarNomes } from "../organizador/formato.ts";
import { ListaDoTelao } from "./TelaoParado.tsx";

/** O avatar do campeão é desenhado neste tamanho; o CSS o estica com a escala do telão. */
const AVATAR_CAMPEAO = 128;

/**
 * O fim do jogo no telão (CEN-54, DT-08, DT-15): sob o "FIM DE JOGO!" dourado, quem teve mais vitórias com avatar e "3 vitórias" (empatados, na mesma linha); o
 * placar em grade, sem tempo, e só o melhor tempo da noite, numa linha (D-51). Sem teclas.
 */
export function TelaoFim({ retrato }: { retrato: Extract<Retrato, { tipo: "fim" }> }) {
  const melhor = retrato.melhorDaNoite;
  // posições pela D-91: os primeiros são os que ficaram em 1º, e só se ganharam alguma
  const campeoes = retrato.placar.filter(
    (l, i) => (retrato.posicoes[i] ?? i + 1) === 1 && l.vitorias > 0,
  );
  const primeiro = campeoes[0];
  return (
    <div className="telao-fim">
      <div className="telao-fim-lado">
        <div className="telao-fim-titulo">
          <DisplayMensagem tom="vitoria" titulo={FIM_DE_JOGO} />
        </div>
        {primeiro !== undefined && (
          <div className="telao-heroi telao-campeao">
            <div className="telao-campeao-item">
              {campeoes.map((c) => (
                <Avatar key={c.participacaoId} dados={c.avatar} tamanho={AVATAR_CAMPEAO} />
              ))}
              <p>
                <span className="telao-campeao-nome">
                  {juntarNomes(campeoes.map((c) => c.nome))}
                </span>
                <span className="telao-campeao-vitorias">{vitorias(primeiro.vitorias)}</span>
              </p>
            </div>
          </div>
        )}
        {melhor !== null && (
          <p className="telao-melhor telao-apoio">
            {`${MELHOR_DA_NOITE} · ${melhor.nome} · ${emSegundos(melhor.ms)}`}
          </p>
        )}
      </div>
      <ListaDoTelao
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
    </div>
  );
}

import type { Retrato } from "@bdv/domain";
import { Bloco } from "../componentes/Bloco.tsx";
import { DisplayLista } from "../componentes/DisplayLista.tsx";
import { DisplayMensagem } from "../componentes/DisplayMensagem.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import { emSegundos } from "./formato.ts";
import {
  FIM_DE_JOGO,
  MELHOR_DA_NOITE,
  PLACAR,
  posicaoN,
  SEM_PLACAR,
  VOLTAR_AO_INICIO,
  vitorias,
} from "./textos.ts";

/**
 * O "FIM DE JOGO!" (CEN-54, spec §6.10): o placar de vitórias, com a minha linha (pelo `eu` do
 * retrato) em destaque e o meu melhor tempo, e o melhor tempo da noite. Sem teclas de jogo: só
 * VOLTAR AO INÍCIO, que navega sem mandar nada (o jogo encerrado recusaria um `sair`).
 */
export function ModuloFim({
  retrato,
  aoVoltar,
}: {
  retrato: Extract<Retrato, { tipo: "fim" }>;
  aoVoltar(): void;
}) {
  const melhor = retrato.melhorDaNoite;
  return (
    <Bloco titulo={retrato.nomeJogo}>
      <DisplayMensagem tom="vitoria" titulo={FIM_DE_JOGO} />
      <DisplayLista
        rotulo={PLACAR}
        itens={retrato.placar.map((l, i) => {
          const minha = l.participacaoId === retrato.eu;
          return {
            id: l.participacaoId,
            nome: l.nome,
            avatar: l.avatar,
            posicao: posicaoN(retrato.posicoes[i] ?? i + 1),
            detalhe: vitorias(l.vitorias),
            ...(minha && l.melhorMs !== null ? { valor: emSegundos(l.melhorMs) } : {}),
            destaque: minha,
          };
        })}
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
      <Tecla onClick={aoVoltar}>{VOLTAR_AO_INICIO}</Tecla>
    </Bloco>
  );
}

import type { ItemOrdemVisivel, Retrato, RodadaVisivel } from "@bdv/domain";
import { useEffect, useRef } from "react";
import type { DadosAvatar } from "../componentes/avatar/estilos.ts";
import type { ItemLista } from "../componentes/DisplayLista.tsx";
import { DisplayMensagem, type TomMensagem } from "../componentes/DisplayMensagem.tsx";
import { emSegundos } from "../jogador/formato.ts";
import type { MemoriaJogo } from "../jogador/memoriaDaPagina.ts";
import {
  apoioEmpate,
  E_O_RESULTADO,
  E_O_VENCEDOR,
  EMPATE,
  NINGUEM_VENCEU,
  ORDEM_DE_CHEGADA,
  posicaoN,
  RODADA_PARADA,
  SEM_ORDEM,
  venceu,
} from "../jogador/textos.ts";
import { useRevelacao } from "../jogador/useRevelacao.ts";
import { juntarNomes } from "../organizador/formato.ts";
import { venceram } from "../organizador/textos.ts";
import { ListaDoTelao } from "./TelaoParado.tsx";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;
type Resultado = NonNullable<RodadaVisivel["resultado"]>;

type Mensagem = {
  tom: TomMensagem;
  titulo: string;
  apoio?: string;
  valor?: string;
  avatar?: DadosAvatar;
};

/** A frase grande do resultado (spec §6.9; D-66 nos estados do empate). */
function mensagemDo(resultado: Resultado | null): Mensagem {
  if (resultado === null || resultado.tipo === "parada")
    return { tom: "parada", titulo: RODADA_PARADA };
  const nomes = resultado.vencedores.flatMap(
    (id) => resultado.ordem.find((i) => i.participacaoId === id)?.nome ?? [],
  );
  switch (resultado.tipo) {
    case "vencedor": {
      const item = resultado.ordem.find((i) => i.participacaoId === resultado.vencedores[0]);
      const valor = emSegundos(item?.ms ?? null);
      return {
        tom: "vitoria",
        titulo: venceu(item?.nome ?? ""),
        ...(item === undefined ? {} : { avatar: item.avatar }),
        ...(valor === "" ? {} : { valor }),
      };
    }
    case "ninguem":
      return { tom: "semVencedor", titulo: NINGUEM_VENCEU };
    case "empate":
      switch (resultado.empate) {
        case "dividido": {
          // os empatados com o tempo (DT-18): é o mesmo para todos
          const ms = resultado.ordem.find((i) => i.participacaoId === resultado.vencedores[0])?.ms;
          const valor = emSegundos(ms ?? null);
          return { tom: "vitoria", titulo: venceram(nomes), ...(valor === "" ? {} : { valor }) };
        }
        case "ignorado":
          return { tom: "semVencedor", titulo: NINGUEM_VENCEU };
        case "desempatado":
          return { tom: "empate", titulo: EMPATE, apoio: juntarNomes(nomes) };
        default:
          return { tom: "empate", titulo: EMPATE, apoio: apoioEmpate(juntarNomes(nomes)) };
      }
  }
}

const ORDEM_DA_SITUACAO: Record<ItemOrdemVisivel["situacao"], number> = {
  tempo: 0,
  queimou: 1,
  naoApertou: 2,
};

/**
 * A ordem de chegada sem tempo nenhum (o do vencedor está na frase), com o 1º destacado; QUEIMOU
 * e NÃO APERTOU por último, com o sinal e sem posição (D-26, DT-05).
 */
function itensDaOrdem(resultado: Resultado | null): ItemLista[] {
  return [...(resultado?.ordem ?? [])]
    .sort((a, b) => ORDEM_DA_SITUACAO[a.situacao] - ORDEM_DA_SITUACAO[b.situacao])
    .map((i) => {
      const sinal =
        i.situacao === "queimou" ? "queimou" : i.situacao === "naoApertou" ? "naoApertou" : null;
      const comPosicao = sinal === null && i.posicao !== null;
      return {
        id: i.participacaoId,
        nome: i.nome,
        avatar: i.avatar,
        ...(comPosicao && i.posicao !== null ? { posicao: posicaoN(i.posicao) } : {}),
        ...(sinal === null ? {} : { sinal }),
        ...(comPosicao && i.posicao === 1 ? { destaque: true } : {}),
      };
    });
}

function ResultadoNaTela({ retrato }: { retrato: RetratoJogo }) {
  const resultado = retrato.rodada?.resultado ?? null;
  return (
    <div className="telao-fase">
      <div className="telao-heroi">
        <DisplayMensagem {...mensagemDo(resultado)} />
      </div>
      <div className="telao-apoio">
        <ListaDoTelao rotulo={ORDEM_DE_CHEGADA} itens={itensDaOrdem(resultado)} vazio={SEM_ORDEM} />
      </div>
    </div>
  );
}

/**
 * A revelação (CEN-43, 52, 53): com pausa, "E O VENCEDOR É…" e o rufar; depois o resultado, e a
 * vitória e o confete só para um vencedor ou um empate dividido. Sem pausa (o telão abriu depois
 * do fim), o resultado direto, sem som (D-57, D-72). O `aoRevelar` lê o retrato do fim da pausa.
 */
export function TelaoRevelacao({
  retrato,
  rodadaId,
  comPausa,
  memoria,
  aoComecar,
  aoVitoria,
  aoMudarPausa,
}: {
  retrato: RetratoJogo;
  rodadaId: string;
  comPausa: boolean;
  memoria: MemoriaJogo;
  /** O rufar, no começo da pausa. */
  aoComecar(): void;
  /** A vitória e o confete. */
  aoVitoria(): void;
  /** Quando a pausa liga e quando desliga, e `false` ao desmontar (o aviso de versão nova). */
  aoMudarPausa(emPausa: boolean): void;
}) {
  const { emPausa } = useRevelacao({
    memoria,
    rodadaId,
    comPausa,
    aoComecar,
    aoRevelar() {
      const resultado = retrato.rodada?.id === rodadaId ? retrato.rodada.resultado : null;
      if (resultado?.tipo === "vencedor" || resultado?.empate === "dividido") aoVitoria();
    },
  });
  const mudarPausa = useRef(aoMudarPausa);
  mudarPausa.current = aoMudarPausa;
  useEffect(() => {
    mudarPausa.current(emPausa);
  }, [emPausa]);
  useEffect(() => () => mudarPausa.current(false), []);
  if (emPausa) {
    // como no celular: "E O VENCEDOR É…" só quando há um vencedor; senão, "E O RESULTADO É…" (J-13)
    const resultado = retrato.rodada?.id === rodadaId ? retrato.rodada.resultado : null;
    return (
      <div className="telao-fase telao-heroi">
        <DisplayMensagem
          tom="aguardando"
          titulo={resultado?.tipo === "vencedor" ? E_O_VENCEDOR : E_O_RESULTADO}
        />
      </div>
    );
  }
  return <ResultadoNaTela retrato={retrato} />;
}

/** A rodada parada: "RODADA PARADA", sem pausa e sem som. */
export function TelaoParada({ retrato }: { retrato: RetratoJogo }) {
  return <ResultadoNaTela retrato={retrato} />;
}

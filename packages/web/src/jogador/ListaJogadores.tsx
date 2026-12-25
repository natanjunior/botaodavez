import type { Retrato } from "@bdv/domain";
import type { RefObject } from "react";
import { DisplayLista, type ItemLista } from "../componentes/DisplayLista.tsx";
import { JOGADORES, RIVAIS, SEM_JOGADORES, SEM_RIVAIS } from "./textos.ts";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

/** Até aqui os rivais vão em linhas; acima, no modo compacto (DESIGN.md). */
const RIVAIS_EM_LINHAS = 4;

/**
 * Na sala, todos com o sinal de presença (CEN-18); na rodada, os escalados com "já apertou" ou
 * "aguardando", sem tempo (CEN-30, D-26). Eu fico destacado. O `<div>` em volta recebe o foco
 * quando a linha focada some (Task 10): o `DisplayLista` não aceita `ref` nem `tabIndex`.
 */
export function ListaJogadores({
  retrato,
  modo,
  lista,
}: {
  retrato: RetratoJogo;
  modo: "sala" | "rodada";
  lista: RefObject<HTMLDivElement | null>;
}) {
  const titulo = modo === "sala" ? JOGADORES : RIVAIS;
  const itens = modo === "sala" ? itensDaSala(retrato) : itensDaRodada(retrato);
  return (
    // `role="group"`: um `<div>` sem papel não pode levar `aria-label`; `<fieldset>` é de formulário
    // biome-ignore lint/a11y/useSemanticElements: um grupo que só recebe o foco devolvido, sem campos
    <div role="group" tabIndex={-1} ref={lista} aria-label={titulo} className="jogador-lista">
      <DisplayLista
        rotulo={titulo}
        itens={itens}
        modo={modo === "rodada" && itens.length > RIVAIS_EM_LINHAS ? "compacto" : "linhas"}
        vazio={modo === "sala" ? SEM_JOGADORES : SEM_RIVAIS}
      />
    </div>
  );
}

function itensDaSala(r: RetratoJogo): ItemLista[] {
  return r.jogadores.map((j) => ({
    id: j.participacaoId,
    nome: j.nome,
    avatar: j.avatar,
    sinal: j.presenca,
    destaque: j.participacaoId === r.eu,
  }));
}

function itensDaRodada(r: RetratoJogo): ItemLista[] {
  const rodada = r.rodada;
  if (rodada === null) return [];
  const jogadores = new Map(r.jogadores.map((j) => [j.participacaoId, j]));
  // quem já saiu do jogo não está em `jogadores` e fica de fora, como em `nomesDosEscalados`
  return rodada.escalados.flatMap((id): ItemLista[] => {
    const j = jogadores.get(id);
    if (j === undefined) return [];
    return [
      {
        id,
        nome: j.nome,
        avatar: j.avatar,
        sinal: rodada.respondeu.includes(id) ? "apertou" : "aguardando",
        destaque: id === r.eu,
      },
    ];
  });
}

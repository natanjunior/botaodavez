import type { Retrato } from "@bdv/domain";
import { DisplayLista, type ItemLista } from "../componentes/DisplayLista.tsx";
import { JOGADORES, SEM_JOGADORES } from "./textos.ts";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

/**
 * JOGADORES (spec R1 §7.4, DJ-13): todos com o sinal de presença (CEN-18), em todo momento,
 * nunca a ordem de chegada; eu fico destacado. Mora num contêiner de linha fina, abaixo do card da
 * rodada. O "já respondeu" da rodada é do display do card (DJ-15), e o foco devolvido nunca vem
 * para cá: vai ao título do card.
 */
export function ListaJogadores({ retrato }: { retrato: RetratoJogo }) {
  return (
    <div className="jogador-lista">
      <DisplayLista rotulo={JOGADORES} itens={itensDaSala(retrato)} vazio={SEM_JOGADORES} />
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

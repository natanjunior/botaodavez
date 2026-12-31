import type { Retrato } from "@bdv/domain";
import type { ItemLista } from "../componentes/DisplayLista.tsx";
import { JOGADORES, rodadaN, SEM_JOGADORES } from "../jogador/textos.ts";
import { ListaDoTelao } from "./TelaoParado.tsx";
import { VALENDO } from "./textos.ts";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

/** Até aqui o confronto vai com os nomes ("Natan × Fer"); acima, só o "VALENDO!". */
const CONFRONTO_COM_NOMES = 4;

/**
 * A rodada em andamento (CEN-30, 52): "RODADA <n>", "VALENDO!" e o confronto; embaixo, os
 * escalados com "já apertou" ou "aguardando"/"offline". Nenhum tempo: o retrato do telão não traz
 * respostas (o suspense).
 */
export function TelaoRodada({ retrato }: { retrato: RetratoJogo }) {
  const rodada = retrato.rodada;
  if (rodada === null) return null;
  const jogadores = new Map(retrato.jogadores.map((j) => [j.participacaoId, j]));
  // quem já saiu do jogo não está em `jogadores` e fica de fora, como no celular
  const itens = rodada.escalados.flatMap((id): ItemLista[] => {
    const j = jogadores.get(id);
    if (j === undefined) return [];
    const sinal = rodada.respondeu.includes(id)
      ? "apertou"
      : j.presenca === "offline"
        ? "offline"
        : "aguardando";
    return [{ id, nome: j.nome, avatar: j.avatar, sinal }];
  });
  const comNomes = itens.length <= CONFRONTO_COM_NOMES;
  return (
    <div className="telao-fase">
      <h2 className="telao-fase-titulo">{rodadaN(rodada.numero)}</h2>
      <div className="telao-linha">
        <p className="telao-confronto telao-heroi">
          {comNomes ? itens.map((i) => i.nome).join(" × ") : VALENDO}
        </p>
        {comNomes && <p className="telao-apoio">{VALENDO}</p>}
      </div>
      <div className="telao-apoio">
        <ListaDoTelao rotulo={JOGADORES} itens={itens} vazio={SEM_JOGADORES} />
      </div>
    </div>
  );
}

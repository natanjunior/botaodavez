import type { Retrato } from "@bdv/domain";
import type { ItemLista } from "../componentes/DisplayLista.tsx";
import { JOGADORES, SEM_JOGADORES } from "../jogador/textos.ts";
import { ListaDoTelao } from "./TelaoParado.tsx";
import { jaApertaram, naDisputa, rodadaValendo } from "./textos.ts";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

/** Até aqui o confronto vai com os nomes ("Natan × Fer"); acima, "8 NA DISPUTA". */
const CONFRONTO_COM_NOMES = 4;

/**
 * A rodada em andamento (CEN-30, 52): "RODADA <n> · VALENDO!" e o confronto dominam; embaixo, os
 * escalados com "já apertou" ou "aguardando"/"offline" e "JÁ APERTARAM 3/8" (DT-14). Nenhum
 * tempo: o retrato do telão não traz respostas (o suspense).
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
  const confronto =
    itens.length > CONFRONTO_COM_NOMES
      ? naDisputa(itens.length)
      : itens.map((i) => i.nome).join(" × ");
  const apertaram = rodada.escalados.filter((id) => rodada.respondeu.includes(id)).length;
  return (
    <div className="telao-fase">
      <h2 className="telao-fase-titulo">{rodadaValendo(rodada.numero)}</h2>
      <div className="telao-linha">
        <p className="telao-confronto telao-heroi">{confronto}</p>
        <p className="telao-apoio">{jaApertaram(apertaram, rodada.escalados.length)}</p>
      </div>
      <div className="telao-apoio">
        <ListaDoTelao rotulo={JOGADORES} itens={itens} vazio={SEM_JOGADORES} />
      </div>
    </div>
  );
}

import type { Retrato } from "@bdv/domain";
import { DisplayLista, type ItemLista } from "../componentes/DisplayLista.tsx";
import { DisplayMensagem } from "../componentes/DisplayMensagem.tsx";
import { JOGADORES, rodadaN, SEM_JOGADORES } from "../jogador/textos.ts";
import { JOGADORES_EM_LINHAS } from "./TelaoParado.tsx";
import { VALENDO } from "./textos.ts";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

/**
 * A rodada em andamento (CEN-30, 52): "RODADA <n>" · "VALENDO!" e os escalados com "já apertou"
 * ou "aguardando"/"offline". Nenhum tempo: o retrato do telão não traz respostas (o suspense).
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
  const titulo = rodadaN(rodada.numero);
  return (
    // sem `Bloco`: o título dele repetiria o "RODADA <n>" da mensagem
    <div className="telao-palco">
      <DisplayMensagem tom="aviso" titulo={titulo} apoio={VALENDO} />
      <DisplayLista
        rotulo={JOGADORES}
        itens={itens}
        modo={itens.length > JOGADORES_EM_LINHAS ? "compacto" : "linhas"}
        vazio={SEM_JOGADORES}
      />
    </div>
  );
}

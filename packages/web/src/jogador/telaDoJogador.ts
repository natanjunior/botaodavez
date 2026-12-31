import { type DadosAvatar, FECHAMENTO, type Retrato } from "@bdv/domain";
import { type MemoriaJogo, mesmaEscalacao } from "./memoriaDaPagina.ts";

export type Tela =
  | { tipo: "carregando" }
  | { tipo: "erroPrograma" } // fechamento 4400
  | { tipo: "naoExiste" } // 4404, 4410 ou retrato naoExiste
  | { tipo: "entrar"; motivo: "novo" | "recusado" | "saiu" | "removido" }
  | { tipo: "aguardando"; nome: string; avatar: DadosAvatar }
  | { tipo: "fim" }
  | { tipo: "rodada"; rodadaId: string; foraDesta: boolean }
  | { tipo: "espectador"; rodadaId: string }
  | { tipo: "resultado"; rodadaId: string; revelar: boolean; escaladoParaProxima: boolean }
  | { tipo: "parada"; rodadaId: string; escaladoParaProxima: boolean }
  | { tipo: "escalado" }
  | { tipo: "sala" }
  | { tipo: "trocarNome" };

export type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

/**
 * Qual momento o celular mostra (spec §6.4). Só lê a memória da página. TROCAR NOME E AVATAR é uma
 * tela (spec R2 §5.9), aberta pelo painel do avatar; a rodada em andamento toma o lugar dela.
 */
export function telaDoJogador(e: {
  retrato: Retrato | null;
  fechamento: number | null;
  memoria: MemoriaJogo;
  trocarNomeAberto: boolean;
}): Tela {
  if (e.fechamento === FECHAMENTO.naoExiste || e.fechamento === FECHAMENTO.apagado) {
    return { tipo: "naoExiste" };
  }
  if (e.fechamento === FECHAMENTO.semOla) return { tipo: "erroPrograma" };
  const r = e.retrato;
  if (r === null) return { tipo: "carregando" };
  switch (r.tipo) {
    case "naoExiste":
      return { tipo: "naoExiste" };
    case "entrar":
      return { tipo: "entrar", motivo: "novo" };
    case "recusado":
      return { tipo: "entrar", motivo: "recusado" };
    case "fora":
      return { tipo: "entrar", motivo: r.motivo };
    case "aguardando":
      return { tipo: "aguardando", nome: r.nome, avatar: r.avatar };
    case "fim":
      return { tipo: "fim" };
    case "jogo": {
      const tela = telaDoJogo(r, e.memoria);
      if (e.trocarNomeAberto && tela.tipo !== "rodada" && tela.tipo !== "espectador") {
        return { tipo: "trocarNome" };
      }
      return tela;
    }
  }
}

function telaDoJogo(r: RetratoJogo, m: MemoriaJogo): Tela {
  const eu = r.eu;
  const rodada = r.rodada;
  const escalado = eu !== null && r.escalacao.includes(eu);
  if (rodada !== null) {
    const id = rodada.id;
    const joguei = eu !== null && rodada.escalados.includes(eu);
    if (rodada.estado === "emAndamento") {
      return joguei
        ? { tipo: "rodada", rodadaId: id, foraDesta: m.foraDesta.has(id) }
        : { tipo: "espectador", rodadaId: id };
    }
    const escalacao = m.escalacaoDoResultado.get(id);
    const vale =
      !m.resultadoVencido.has(id) &&
      escalacao !== undefined &&
      mesmaEscalacao(escalacao, r.escalacao) &&
      (m.vistasEmAndamento.has(id) || joguei);
    if (vale) {
      // D-67, J-14: escalado durante a rodada, no resultado e na parada
      const escaladoParaProxima = m.escaladoDurante === id && escalado;
      if (rodada.estado === "parada") return { tipo: "parada", rodadaId: id, escaladoParaProxima };
      return {
        tipo: "resultado",
        rodadaId: id,
        revelar: m.revelar.get(id) ?? false,
        escaladoParaProxima,
      };
    }
  }
  return escalado ? { tipo: "escalado" } : { tipo: "sala" };
}

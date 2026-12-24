import { ultimaRodada } from "./jogo.ts";
import { type ItemPlacar, placar } from "./placar.ts";
import { bloqueioJogar } from "./rodada.ts";
import type {
  DadosAvatar,
  EstadoJogo,
  EstadoPresenca,
  Participacao,
  Recusa,
  Resposta,
  ResultadoRodada,
  Rodada,
} from "./tipos.ts";

/**
 * Quem vai ver o retrato; o servidor escolhe: mesa logada → `organizador`; telão → `telao`;
 * identidade com participação (`participacaoAtual`) → `jogador` com o id dela; senão → `visitante`.
 */
export type Publico =
  | { tipo: "organizador" }
  | { tipo: "telao" }
  | { tipo: "jogador"; participacaoId: string }
  | { tipo: "visitante"; identidade: string | null };

/** `vistoPorUltimo` só sai para o organizador. */
export type JogadorVisivel = {
  participacaoId: string;
  nome: string;
  avatar: DadosAvatar;
  presenca: EstadoPresenca;
  vistoPorUltimo: number | null;
};

export type ItemOrdemVisivel = {
  participacaoId: string;
  posicao: number | null;
  situacao: Resposta["tipo"];
  ms: number | null;
};

/** Sem `iniciadaEm`: o celular recebe a duração, nunca um horário (RN-13). */
export type RodadaVisivel = {
  id: string;
  numero: number;
  estado: Rodada["estado"];
  duracaoAmareloMs: number;
  escalados: string[];
  respondeu: string[];
  respostas: Record<string, Resposta>;
  resultado: {
    tipo: ResultadoRodada["tipo"];
    vencedores: string[];
    ordem: ItemOrdemVisivel[];
    empate: ResultadoRodada["empate"];
  } | null;
  desempateDe: string | null;
};

export type VencedorVisivel = {
  participacaoId: string;
  nome: string;
  avatar: DadosAvatar;
  ms: number;
};

export type PedidoVisivel = { participacaoId: string; nome: string; avatar: DadosAvatar };

type Cabecalho = { codigo: string; nomeJogo: string };

export type Retrato =
  | { tipo: "naoExiste" }
  | ({ tipo: "entrar" } & Cabecalho)
  | ({ tipo: "aguardando"; nome: string; avatar: DadosAvatar } & Cabecalho)
  | ({ tipo: "recusado" } & Cabecalho)
  | ({ tipo: "fora"; motivo: "saiu" | "removido" } & Cabecalho)
  | ({
      tipo: "jogo";
      publico: "organizador" | "telao" | "jogador";
      eu: string | null;
      jogadores: JogadorVisivel[];
      pedidos: PedidoVisivel[];
      escalacao: string[];
      bloqueioJogar: Recusa | null;
      rodada: RodadaVisivel | null;
      ultimosVencedores: VencedorVisivel[];
      placar: ItemPlacar[];
    } & Cabecalho)
  | {
      tipo: "fim";
      nomeJogo: string;
      placar: ItemPlacar[];
      melhorDaNoite: VencedorVisivel | null;
    };

/** O retrato que cada público pode ver (D-26, D-27). Nenhum traz `identidade`. */
export function projetar(estado: EstadoJogo, publico: Publico): Retrato {
  if (estado.encerrado) return projetarEncerrado(estado, publico);
  const cabecalho: Cabecalho = { codigo: estado.codigo, nomeJogo: estado.nome };
  switch (publico.tipo) {
    case "organizador":
    case "telao":
      return retratoJogo(estado, publico.tipo, null);
    case "visitante":
      return { tipo: "entrar", ...cabecalho };
    case "jogador": {
      const p = estado.participacoes[publico.participacaoId];
      if (p === undefined) return { tipo: "naoExiste" };
      switch (p.estado) {
        case "ativo":
          return retratoJogo(estado, "jogador", p.id);
        case "pendente":
          return { tipo: "aguardando", ...cabecalho, nome: p.nome, avatar: p.avatar };
        case "recusado":
          return { tipo: "recusado", ...cabecalho };
        case "saiu":
        case "removido":
          return { tipo: "fora", motivo: p.estado, ...cabecalho };
      }
    }
  }
}

/** Só quem chegou a jogar vê o fim; os outros veem o mesmo que um código inexistente (CEN-10). */
function projetarEncerrado(estado: EstadoJogo, publico: Publico): Retrato {
  switch (publico.tipo) {
    case "organizador":
      return retratoFim(estado, () => true);
    case "telao":
      return retratoFim(estado, () => false);
    case "jogador": {
      const p = estado.participacoes[publico.participacaoId];
      if (p?.jaParticipou !== true) return { tipo: "naoExiste" };
      return retratoFim(estado, mesmaIdentidade(estado, p.identidade));
    }
    case "visitante": {
      const { identidade } = publico;
      const participou = Object.values(estado.participacoes).some(
        (p) => p.identidade === identidade && p.jaParticipou,
      );
      if (identidade === null || !participou) return { tipo: "naoExiste" };
      return retratoFim(estado, mesmaIdentidade(estado, identidade));
    }
  }
}

function mesmaIdentidade(estado: EstadoJogo, identidade: string): (id: string) => boolean {
  return (id) => estado.participacoes[id]?.identidade === identidade;
}

/**
 * O "FIM DE JOGO!": vitórias para todos; o melhor tempo da noite para todos; os demais
 * `melhorMs` só nas linhas em que `veTempo` (Ruling 5, D-26).
 */
function retratoFim(estado: EstadoJogo, veTempo: (participacaoId: string) => boolean): Retrato {
  const linhas = placar(estado);
  let melhor: ItemPlacar | null = null;
  for (const linha of linhas)
    if (linha.melhorMs !== null && (melhor?.melhorMs == null || linha.melhorMs < melhor.melhorMs))
      melhor = linha;
  return {
    tipo: "fim",
    nomeJogo: estado.nome,
    placar: linhas.map((l) => (veTempo(l.participacaoId) ? l : { ...l, melhorMs: null })),
    melhorDaNoite:
      melhor?.melhorMs == null
        ? null
        : {
            participacaoId: melhor.participacaoId,
            nome: melhor.nome,
            avatar: melhor.avatar,
            ms: melhor.melhorMs,
          },
  };
}

function retratoJogo(
  estado: EstadoJogo,
  publico: "organizador" | "telao" | "jogador",
  eu: string | null,
): Retrato {
  const organizador = publico === "organizador";
  const porPedido = (estadoP: Participacao["estado"]): Participacao[] =>
    Object.values(estado.participacoes)
      .filter((p) => p.estado === estadoP)
      .sort((a, b) => a.pedidoEm - b.pedidoEm);
  const rodada = ultimaRodada(estado);
  return {
    tipo: "jogo",
    publico,
    codigo: estado.codigo,
    nomeJogo: estado.nome,
    eu,
    jogadores: porPedido("ativo").map((p) => ({
      participacaoId: p.id,
      nome: p.nome,
      avatar: p.avatar,
      presenca: p.presenca,
      vistoPorUltimo: organizador ? p.vistoPorUltimo : null,
    })),
    pedidos: organizador
      ? porPedido("pendente").map((p) => ({ participacaoId: p.id, nome: p.nome, avatar: p.avatar }))
      : [],
    escalacao: [...estado.escalacao],
    bloqueioJogar: organizador ? bloqueioJogar(estado) : null,
    rodada:
      rodada === null ? null : rodadaVisivel(rodada, organizador ? () => true : (id) => id === eu),
    ultimosVencedores: ultimosVencedores(estado),
    placar: organizador ? placar(estado) : [],
  };
}

/**
 * `veTempo(id)`: se o público vê a resposta de `id`. O tempo dos vencedores é de todos; o
 * telão não vê nenhuma outra (`veTempo` sempre falso).
 */
function rodadaVisivel(
  rodada: Rodada,
  veTempo: (participacaoId: string) => boolean,
): RodadaVisivel {
  const resultado = rodada.resultado;
  return {
    id: rodada.id,
    numero: rodada.numero,
    estado: rodada.estado,
    duracaoAmareloMs: rodada.duracaoAmareloMs,
    escalados: [...rodada.escalados],
    respondeu: rodada.escalados.filter((id) => rodada.respostas[id] !== undefined),
    respostas: Object.fromEntries(Object.entries(rodada.respostas).filter(([id]) => veTempo(id))),
    resultado:
      resultado === null
        ? null
        : {
            tipo: resultado.tipo,
            vencedores: [...resultado.vencedores],
            ordem: resultado.ordem.map((item) => ({
              participacaoId: item.participacaoId,
              posicao: item.posicao,
              situacao: item.resposta.tipo,
              ms:
                item.resposta.tipo === "tempo" &&
                (resultado.vencedores.includes(item.participacaoId) || veTempo(item.participacaoId))
                  ? item.resposta.ms
                  : null,
            })),
            empate: resultado.empate,
          },
    desempateDe: rodada.desempateDe,
  };
}

/** Da última rodada fechada com vencedor ou empate dividido, com o tempo (CEN-51). */
function ultimosVencedores(estado: EstadoJogo): VencedorVisivel[] {
  for (let i = estado.rodadas.length - 1; i >= 0; i -= 1) {
    const rodada = estado.rodadas[i];
    const resultado = rodada?.resultado;
    if (rodada?.estado !== "fechada" || resultado == null) continue;
    if (resultado.tipo !== "vencedor" && resultado.empate !== "dividido") continue;
    return resultado.vencedores.flatMap((id): VencedorVisivel[] => {
      const p = estado.participacoes[id];
      const resposta = rodada.respostas[id];
      if (p === undefined || resposta?.tipo !== "tempo") return [];
      return [{ participacaoId: id, nome: p.nome, avatar: p.avatar, ms: resposta.ms }];
    });
  }
  return [];
}

import { ultimaRodada } from "./consultas.ts";
import { type ItemPlacar, placar, posicoesDoPlacar } from "./placar.ts";
import { bloqueioJogar, empatePendente } from "./rodada.ts";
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

/** Leva nome e avatar: quem saiu ou foi tirado na rodada não está em `jogadores` (Ruling 7). */
export type ItemOrdemVisivel = {
  participacaoId: string;
  nome: string;
  avatar: DadosAvatar;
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

/**
 * O empate que a mesa pode decidir (`empatePendente`); `bloqueio` é o que o "Desempatar"
 * recusaria agora (CEN-47). "Os dois ganham" não tem trava.
 */
export type EmpateVisivel = { rodadaId: string; vencedores: string[]; bloqueio: Recusa | null };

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
      /** Só para o organizador; telão e jogador recebem `null`. */
      empate: EmpateVisivel | null;
      rodada: RodadaVisivel | null;
      ultimosVencedores: VencedorVisivel[];
      placar: ItemPlacar[];
    } & Cabecalho)
  | {
      tipo: "fim";
      nomeJogo: string;
      placar: ItemPlacar[];
      /** A posição de cada linha do `placar` (D-91), calculada antes de esconder os tempos. */
      posicoes: number[];
      melhorDaNoite: VencedorVisivel | null;
      /** A linha do `placar` de quem vê; `null` na mesa, no telão e sem linha no placar. */
      eu: string | null;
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
      return retratoFim(estado, () => true, null);
    case "telao":
      return retratoFim(estado, () => false, null);
    case "jogador": {
      // Pela identidade, como o visitante (Ruling 6): quem jogou, saiu e pediu de novo ainda vê.
      const p = estado.participacoes[publico.participacaoId];
      return p === undefined ? { tipo: "naoExiste" } : fimDaIdentidade(estado, p.identidade);
    }
    case "visitante":
      return publico.identidade === null
        ? { tipo: "naoExiste" }
        : fimDaIdentidade(estado, publico.identidade);
  }
}

/** `fim` se alguma participação da identidade virou `ativo` alguma vez (D-27); senão `naoExiste`. */
function fimDaIdentidade(estado: EstadoJogo, identidade: string): Retrato {
  const participacoes = Object.values(estado.participacoes);
  if (!participacoes.some((p) => p.identidade === identidade && p.jaParticipou))
    return { tipo: "naoExiste" };
  const daIdentidade = (id: string): boolean => estado.participacoes[id]?.identidade === identidade;
  // Pode não ser a participação de quem pergunta: a linha é a da que estava no jogo no fim (D-49).
  const eu = placar(estado).find((l) => daIdentidade(l.participacaoId))?.participacaoId ?? null;
  return retratoFim(estado, daIdentidade, eu);
}

/**
 * O "FIM DE JOGO!": vitórias para todos; o melhor tempo da noite para todos; os demais
 * `melhorMs` só nas linhas em que `veTempo` (Ruling 5, D-26).
 */
function retratoFim(
  estado: EstadoJogo,
  veTempo: (participacaoId: string) => boolean,
  eu: string | null,
): Retrato {
  const linhas = placar(estado);
  let melhor: ItemPlacar | null = null;
  for (const linha of linhas)
    if (linha.melhorMs !== null && (melhor?.melhorMs == null || linha.melhorMs < melhor.melhorMs))
      melhor = linha;
  return {
    tipo: "fim",
    nomeJogo: estado.nome,
    placar: linhas.map((l) => (veTempo(l.participacaoId) ? l : { ...l, melhorMs: null })),
    posicoes: posicoesDoPlacar(linhas),
    melhorDaNoite:
      melhor?.melhorMs == null
        ? null
        : {
            participacaoId: melhor.participacaoId,
            nome: melhor.nome,
            avatar: melhor.avatar,
            ms: melhor.melhorMs,
          },
    eu,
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
    empate: organizador ? empateVisivel(estado) : null,
    rodada:
      rodada === null
        ? null
        : rodadaVisivel(estado, rodada, organizador ? () => true : (id) => id === eu),
    ultimosVencedores: ultimosVencedores(estado),
    placar: organizador ? placar(estado) : [],
  };
}

function empateVisivel(estado: EstadoJogo): EmpateVisivel | null {
  const empate = empatePendente(estado);
  if (empate === null) return null;
  return { ...empate, bloqueio: bloqueioJogar(estado, empate.vencedores) };
}

/**
 * `veTempo(id)`: se o público vê a resposta de `id`. O tempo dos vencedores é de todos; o
 * telão não vê nenhuma outra (`veTempo` sempre falso).
 */
function rodadaVisivel(
  estado: EstadoJogo,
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
            ordem: resultado.ordem.flatMap((item): ItemOrdemVisivel[] => {
              const p = estado.participacoes[item.participacaoId];
              if (p === undefined) return [];
              const visivel =
                resultado.vencedores.includes(item.participacaoId) || veTempo(item.participacaoId);
              return [
                {
                  participacaoId: item.participacaoId,
                  nome: p.nome,
                  avatar: p.avatar,
                  posicao: item.posicao,
                  situacao: item.resposta.tipo,
                  ms: item.resposta.tipo === "tempo" && visivel ? item.resposta.ms : null,
                },
              ];
            }),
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

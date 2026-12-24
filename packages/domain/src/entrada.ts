import { rodadaEmAndamento } from "./jogo.ts";
import { chaveNome, normalizarNome } from "./nome.ts";
import { naoApertouAoDeixar } from "./rodada.ts";
import type {
  Comando,
  DadosAvatar,
  EstadoJogo,
  EstadoParticipacao,
  Evento,
  Participacao,
  Recusa,
  Saida,
} from "./tipos.ts";

type DoTipo<T extends Comando["tipo"]> = Extract<Comando, { tipo: T }>;

function recusa(codigo: Recusa["codigo"]): Saida {
  return { ok: false, recusa: { codigo } };
}

/** Só `ativo` e `pendente` ocupam um nome; `exceto` é quem está trocando o próprio. */
function nomeEmUso(estado: EstadoJogo, nome: string, exceto?: string): boolean {
  const chave = chaveNome(nome);
  return Object.values(estado.participacoes).some(
    (p) =>
      p.id !== exceto &&
      (p.estado === "ativo" || p.estado === "pendente") &&
      chaveNome(p.nome) === chave,
  );
}

export function comParticipacao(estado: EstadoJogo, p: Participacao): EstadoJogo {
  return { ...estado, participacoes: { ...estado.participacoes, [p.id]: p } };
}

export function pedirEntrada(
  estado: EstadoJogo,
  comando: DoTipo<"pedirEntrada">,
  agora: number,
): Saida {
  if (Object.hasOwn(estado.participacoes, comando.participacaoId))
    throw new Error(`participacaoId repetido: ${comando.participacaoId}.`);
  const nome = normalizarNome(comando.nome);
  if (nome === null) return recusa("nomeInvalido");
  const daIdentidade = Object.values(estado.participacoes).filter(
    (p) => p.identidade === comando.identidade,
  );
  if (daIdentidade.some((p) => p.estado === "ativo")) return recusa("jaAtivo");
  if (daIdentidade.some((p) => p.estado === "pendente")) return recusa("jaPendente");
  if (nomeEmUso(estado, nome)) return recusa("nomeEmUso");
  // O organizador entra já aceito (RN-67).
  const organizador = comando.organizador;
  const participacao: Participacao = {
    id: comando.participacaoId,
    identidade: comando.identidade,
    nome,
    avatar: copiarAvatar(comando.avatar),
    estado: organizador ? "ativo" : "pendente",
    presenca: "online",
    presencaDesde: agora,
    vistoPorUltimo: null,
    pedidoEm: agora,
    jaParticipou: organizador,
  };
  return {
    ok: true,
    estado: comParticipacao(estado, participacao),
    eventos: [
      { tipo: organizador ? "entradaAceita" : "entradaPedida", participacaoId: participacao.id },
    ],
  };
}

/** Vale também no meio da rodada (RN-60). */
export function aceitar(estado: EstadoJogo, comando: DoTipo<"aceitar">): Saida {
  const p = estado.participacoes[comando.participacaoId];
  if (p?.estado !== "pendente") return recusa("participacaoInexistente");
  return {
    ok: true,
    estado: comParticipacao(estado, { ...p, estado: "ativo", jaParticipou: true }),
    eventos: [{ tipo: "entradaAceita", participacaoId: p.id }],
  };
}

/** Vale também no meio da rodada (RN-60). */
export function recusar(estado: EstadoJogo, comando: DoTipo<"recusar">): Saida {
  const p = estado.participacoes[comando.participacaoId];
  if (p?.estado !== "pendente") return recusa("participacaoInexistente");
  return {
    ok: true,
    estado: comParticipacao(estado, { ...p, estado: "recusado" }),
    eventos: [{ tipo: "entradaRecusada", participacaoId: p.id }],
  };
}

export function sair(estado: EstadoJogo, participacaoId: string, agora: number): Saida {
  return deixarOJogo(estado, participacaoId, "saiu", agora);
}

export function tirarDoJogo(
  estado: EstadoJogo,
  comando: DoTipo<"tirarDoJogo">,
  agora: number,
): Saida {
  return deixarOJogo(estado, comando.participacaoId, "removido", agora);
}

/** Escalado sem resposta na rodada em andamento fica `naoApertou` (B-10). */
function deixarOJogo(
  estado: EstadoJogo,
  participacaoId: string,
  destino: Extract<EstadoParticipacao, "saiu" | "removido">,
  agora: number,
): Saida {
  const p = estado.participacoes[participacaoId];
  if (p?.estado !== "ativo") return recusa("participacaoInexistente");
  let novo = comParticipacao(estado, { ...p, estado: destino });
  const eventos: Evento[] = [
    { tipo: destino === "saiu" ? "jogadorSaiu" : "jogadorRemovido", participacaoId },
  ];
  if (estado.escalacao.includes(participacaoId)) {
    const escalacao = estado.escalacao.filter((id) => id !== participacaoId);
    novo = { ...novo, escalacao };
    eventos.push({ tipo: "escalacaoMudou", escalacao, novos: [] });
  }
  const naRodada = naoApertouAoDeixar(novo, participacaoId, agora);
  return { ok: true, estado: naRodada.estado, eventos: [...eventos, ...naRodada.eventos] };
}

export function renomear(
  estado: EstadoJogo,
  participacaoId: string,
  comando: DoTipo<"renomear">,
): Saida {
  const p = estado.participacoes[participacaoId];
  if (p === undefined) throw new Error(`Participação ${participacaoId} não existe.`);
  if (rodadaEmAndamento(estado) !== null) return recusa("rodadaEmAndamento");
  const nome = normalizarNome(comando.nome);
  if (nome === null) return recusa("nomeInvalido");
  if (nomeEmUso(estado, nome, participacaoId)) return recusa("nomeEmUso");
  const avatar = copiarAvatar(comando.avatar);
  return {
    ok: true,
    estado: comParticipacao(estado, { ...p, nome, avatar }),
    eventos: [{ tipo: "jogadorRenomeado", participacaoId, nome, avatar }],
  };
}

/** Campo a campo: um campo a mais no avatar nunca chega aos retratos. */
function copiarAvatar(avatar: DadosAvatar): DadosAvatar {
  return { estilo: avatar.estilo, semente: avatar.semente };
}

import { duracaoAmarelo } from "./config.ts";
import { comRodada, type DoTipo, recusa, rodadaEmAndamento, ultimaRodada } from "./consultas.ts";
import { calcularResultado } from "./resultado.ts";
import type {
  Entrega,
  EstadoJogo,
  Evento,
  Recusa,
  Resposta,
  ResultadoRodada,
  Rodada,
  Saida,
} from "./tipos.ts";

/** Os ids que não estão `ativo` e `online`. Tela apagada já chega como `offline`. */
export function indisponiveis(estado: EstadoJogo, ids: string[] = estado.escalacao): string[] {
  return ids.filter((id) => {
    const p = estado.participacoes[id];
    return p?.estado !== "ativo" || p.presenca !== "online";
  });
}

/** O que trava o "Jogar" (RN-11); a mesa usa a mesma regra para travar a tecla. */
export function bloqueioJogar(estado: EstadoJogo, ids: string[] = estado.escalacao): Recusa | null {
  if (rodadaEmAndamento(estado) !== null) return { codigo: "rodadaEmAndamento" };
  if (ids.length < 2) return { codigo: "minimoDois" };
  const fora = indisponiveis(estado, ids);
  if (fora.length > 0) return { codigo: "escaladoIndisponivel", ids: fora };
  return null;
}

/** Vale para a próxima rodada; aceita quem está offline, porque quem trava é o "Jogar". */
export function escalar(estado: EstadoJogo, comando: DoTipo<"escalar">): Saida {
  const escalacao = [...new Set(comando.participacaoIds)];
  const invalidos = escalacao.filter((id) => estado.participacoes[id]?.estado !== "ativo");
  if (invalidos.length > 0)
    return { ok: false, recusa: { codigo: "participacaoInexistente", ids: invalidos } };
  const novos = escalacao.filter((id) => !estado.escalacao.includes(id));
  return {
    ok: true,
    estado: { ...estado, escalacao },
    eventos: [{ tipo: "escalacaoMudou", escalacao, novos }],
  };
}

export function jogar(estado: EstadoJogo, comando: DoTipo<"jogar">, agora: number): Saida {
  const bloqueio = bloqueioJogar(estado);
  if (bloqueio !== null) return { ok: false, recusa: bloqueio };
  return iniciarRodada(
    estado,
    ignorarEmpatePendente(estado),
    { ...comando, escalados: [...estado.escalacao], desempateDe: null },
    agora,
  );
}

/**
 * Nova rodada só com os empatados, com a mesma trava do "Jogar" (CEN-47). A escalação não muda.
 */
export function desempatar(
  estado: EstadoJogo,
  comando: DoTipo<"desempatar">,
  agora: number,
): Saida {
  const empate = rodadaComEmpatePendente(estado);
  if (empate === null) return recusa("semEmpate");
  const escalados = [...empate.resultado.vencedores];
  const bloqueio = bloqueioJogar(estado, escalados);
  if (bloqueio !== null) return { ok: false, recusa: bloqueio };
  return iniciarRodada(
    estado,
    resolverEmpate(estado, empate, "desempatado"),
    { ...comando, escalados, desempateDe: empate.id },
    agora,
  );
}

/** "Os dois ganham": todos os empatados vencem (CEN-48). */
export function dividirEmpate(estado: EstadoJogo): Saida {
  const empate = rodadaComEmpatePendente(estado);
  if (empate === null) return recusa("semEmpate");
  return {
    ok: true,
    estado: { ...estado, rodadas: resolverEmpate(estado, empate, "dividido") },
    eventos: [{ tipo: "empateDividido", rodadaId: empate.id }],
  };
}

/** Acrescenta a rodada às `anteriores`, que já vêm com o empate pendente resolvido. */
function iniciarRodada(
  estado: EstadoJogo,
  anteriores: Rodada[],
  nova: { rodadaId: string; sorteio: number; escalados: string[]; desempateDe: string | null },
  agora: number,
): Saida {
  // Id de rodada repetido é erro do servidor, que gera um id novo a cada mensagem; o toque
  // duplo (B-06) quem barra é o `rodadaEmAndamento` do `bloqueioJogar`.
  if (estado.rodadas.some((r) => r.id === nova.rodadaId)) return recusa("rodadaFechada");
  const entregas: Record<string, Entrega> = {};
  for (const id of nova.escalados)
    if (estado.participacoes[id]?.presenca === "online")
      entregas[id] = { primeira: agora, ultima: agora };
  const rodada: Rodada = {
    id: nova.rodadaId,
    numero: estado.rodadas.length + 1,
    escalados: nova.escalados,
    duracaoAmareloMs: duracaoAmarelo(nova.sorteio, estado.config),
    iniciadaEm: agora,
    respostas: {},
    estado: "emAndamento",
    fechadaEm: null,
    resultado: null,
    desempateDe: nova.desempateDe,
    entregas,
  };
  return {
    ok: true,
    estado: { ...estado, rodadas: [...anteriores, rodada] },
    eventos: [
      {
        tipo: "rodadaComecou",
        rodadaId: rodada.id,
        numero: rodada.numero,
        duracaoAmareloMs: rodada.duracaoAmareloMs,
        escalados: rodada.escalados,
        desempateDe: rodada.desempateDe,
      },
    ],
  };
}

type RodadaEmpatada = Rodada & { resultado: ResultadoRodada };

/** Desempate que acabou sem decidir nada: parado, ou sem ninguém com tempo. */
function desempateSemResultado(rodada: Rodada): boolean {
  if (rodada.desempateDe === null) return false;
  return rodada.estado === "parada" || rodada.resultado?.tipo === "ninguem";
}

function temEmpatePendente(rodada: Rodada): rodada is RodadaEmpatada {
  return rodada.resultado?.empate === "pendente";
}

/**
 * A rodada cujo empate ainda pode ser decidido: a última ou, se a última for um desempate sem
 * resultado, a que ele tentou desempatar.
 */
function rodadaComEmpatePendente(estado: EstadoJogo): RodadaEmpatada | null {
  const ultima = ultimaRodada(estado);
  if (ultima === null) return null;
  const rodada = desempateSemResultado(ultima)
    ? estado.rodadas.find((r) => r.id === ultima.desempateDe)
    : ultima;
  return rodada !== undefined && temEmpatePendente(rodada) ? rodada : null;
}

/**
 * O empate que a mesa ainda pode decidir com "Desempatar" ou "Os dois ganham": o da última
 * rodada ou, depois de um desempate sem resultado, o da rodada original (Ruling 4).
 */
export function empatePendente(
  estado: EstadoJogo,
): { rodadaId: string; vencedores: string[] } | null {
  const rodada = rodadaComEmpatePendente(estado);
  return rodada === null
    ? null
    : { rodadaId: rodada.id, vencedores: [...rodada.resultado.vencedores] };
}

/** As rodadas com o empate dessa marcado com o destino dele. */
function resolverEmpate(
  estado: EstadoJogo,
  rodada: RodadaEmpatada,
  empate: ResultadoRodada["empate"],
): Rodada[] {
  return comRodada(estado, { ...rodada, resultado: { ...rodada.resultado, empate } }).rodadas;
}

/** Jogar de novo sem resolver o empate: ninguém vence a rodada empatada. */
function ignorarEmpatePendente(estado: EstadoJogo): Rodada[] {
  const empate = rodadaComEmpatePendente(estado);
  return empate === null ? estado.rodadas : resolverEmpate(estado, empate, "ignorado");
}

/**
 * Grava a rodada que acabou de fechar ou parar. Um desempate sem resultado devolve o empate à
 * rodada original, que volta a `pendente`.
 */
function comRodadaTerminada(estado: EstadoJogo, rodada: Rodada): EstadoJogo {
  const novo = comRodada(estado, rodada);
  if (!desempateSemResultado(rodada)) return novo;
  const original = novo.rodadas.find((r) => r.id === rodada.desempateDe);
  if (original?.resultado == null) return novo;
  const resultado: ResultadoRodada = { ...original.resultado, empate: "pendente" };
  return comRodada(novo, { ...original, resultado });
}

/**
 * Grava as respostas na rodada em andamento e, quando todos os escalados responderam, fecha a
 * rodada uma vez só. Quem chama já conferiu que cada id é escalado e ainda não respondeu.
 */
function registrar(
  estado: EstadoJogo,
  rodada: Rodada,
  novas: [string, Resposta][],
  agora: number,
): { estado: EstadoJogo; eventos: Evento[] } {
  if (novas.length === 0) return { estado, eventos: [] };
  const respostas = { ...rodada.respostas, ...Object.fromEntries(novas) };
  const eventos: Evento[] = novas.map(([participacaoId, resposta]) => ({
    tipo: "respostaRecebida",
    rodadaId: rodada.id,
    participacaoId,
    resposta,
  }));
  if (!rodada.escalados.every((id) => respostas[id] !== undefined))
    return { estado: comRodada(estado, { ...rodada, respostas }), eventos };
  const resultado = calcularResultado(rodada.escalados, respostas);
  eventos.push({ tipo: "rodadaFechada", rodadaId: rodada.id, resultado });
  const fechada: Rodada = { ...rodada, respostas, estado: "fechada", fechadaEm: agora, resultado };
  return { estado: comRodadaTerminada(estado, fechada), eventos };
}

function tempoValido(resposta: Resposta, limiteVerdeMs: number): boolean {
  if (resposta.tipo !== "tempo") return true;
  return Number.isInteger(resposta.ms) && resposta.ms >= 0 && resposta.ms <= limiteVerdeMs;
}

/**
 * Quanto antes do possível um tempo ainda passa (S-05): o relógio da página e o do servidor não
 * andam juntos ao milissegundo.
 */
export const MARGEM_ANTITRAPACA_MS = 150;

/**
 * Um `tempo` só é possível depois do amarelo inteiro e dos `ms` medidos, contados da primeira
 * entrega da rodada (S-05). Nunca da última: quem apertou, caiu e reenvia depois de voltar passa.
 */
function tempoPossivel(rodada: Rodada, participacaoId: string, resposta: Resposta, agora: number) {
  if (resposta.tipo !== "tempo") return true;
  const entrega = rodada.entregas?.[participacaoId];
  if (entrega === undefined) return false;
  return agora >= entrega.primeira + rodada.duracaoAmareloMs + resposta.ms - MARGEM_ANTITRAPACA_MS;
}

/**
 * O `conectou` de um escalado sem resposta, com a rodada em andamento: a rodada chega a ele agora
 * (talvez pela primeira vez). A `primeira` só nasce aqui; a `ultima` anda a cada volta (N15).
 */
export function registrarEntrega(
  estado: EstadoJogo,
  participacaoId: string,
  agora: number,
): EstadoJogo {
  const rodada = rodadaEmAndamento(estado);
  if (
    rodada === null ||
    !rodada.escalados.includes(participacaoId) ||
    rodada.respostas[participacaoId] !== undefined
  )
    return estado;
  const antes = rodada.entregas?.[participacaoId];
  const entrega: Entrega = { primeira: antes?.primeira ?? agora, ultima: agora };
  return comRodada(estado, {
    ...rodada,
    entregas: { ...rodada.entregas, [participacaoId]: entrega },
  });
}

/** Vale em qualquer presença; a primeira resposta é a que vale (B-03). */
export function responder(
  estado: EstadoJogo,
  participacaoId: string,
  comando: DoTipo<"responder">,
  agora: number,
): Saida {
  const rodada = estado.rodadas.find((r) => r.id === comando.rodadaId);
  if (rodada === undefined) return recusa("semRodada");
  if (rodada.estado !== "emAndamento") return recusa("rodadaFechada");
  if (!rodada.escalados.includes(participacaoId)) return recusa("naoEscalado");
  if (rodada.respostas[participacaoId] !== undefined) return recusa("respostaDuplicada");
  if (!tempoValido(comando.resposta, estado.config.limiteVerdeMs))
    return recusa("respostaInvalida");
  if (!tempoPossivel(rodada, participacaoId, comando.resposta, agora))
    return recusa("respostaInvalida");
  return { ok: true, ...registrar(estado, rodada, [[participacaoId, comando.resposta]], agora) };
}

/** A mesa desiste de esperar alguém (D-26). */
export function fecharSem(estado: EstadoJogo, comando: DoTipo<"fecharSem">, agora: number): Saida {
  const rodada = rodadaEmAndamento(estado);
  if (rodada === null) return recusa("semRodada");
  if (!rodada.escalados.includes(comando.participacaoId)) return recusa("naoEscalado");
  if (rodada.respostas[comando.participacaoId] !== undefined) return recusa("respostaDuplicada");
  return {
    ok: true,
    ...registrar(estado, rodada, [[comando.participacaoId, { tipo: "naoApertou" }]], agora),
  };
}

export function parar(estado: EstadoJogo, agora: number): Saida {
  const rodada = rodadaEmAndamento(estado);
  if (rodada === null) return recusa("semRodada");
  return { ok: true, ...pararRodada(estado, rodada, agora) };
}

/** Para a rodada em andamento; usado pelo "Parar" e pelo "Encerrar" (CEN-54). */
export function pararRodada(
  estado: EstadoJogo,
  rodada: Rodada,
  agora: number,
): { estado: EstadoJogo; eventos: Evento[] } {
  const { ordem } = calcularResultado(rodada.escalados, rodada.respostas);
  const parada: Rodada = {
    ...rodada,
    estado: "parada",
    fechadaEm: agora,
    resultado: { tipo: "parada", vencedores: [], ordem, empate: null },
  };
  return {
    estado: comRodadaTerminada(estado, parada),
    eventos: [{ tipo: "rodadaParada", rodadaId: rodada.id }],
  };
}

/**
 * Quem sai ou é tirado no meio da rodada sem ter respondido conta como `naoApertou`, e a rodada
 * fecha se era o último (B-10).
 */
export function naoApertouAoDeixar(
  estado: EstadoJogo,
  participacaoId: string,
  agora: number,
): { estado: EstadoJogo; eventos: Evento[] } {
  const rodada = rodadaEmAndamento(estado);
  if (
    rodada === null ||
    !rodada.escalados.includes(participacaoId) ||
    rodada.respostas[participacaoId] !== undefined
  )
    return { estado, eventos: [] };
  return registrar(estado, rodada, [[participacaoId, { tipo: "naoApertou" }]], agora);
}

/** O instante da trava de segurança da rodada: amarelo, limite no verde e folga (decisão 4). */
function prazoDaRodada(estado: EstadoJogo, rodada: Rodada): number {
  const { limiteVerdeMs, folgaRodadaMs } = estado.config;
  return rodada.iniciadaEm + rodada.duracaoAmareloMs + limiteVerdeMs + folgaRodadaMs;
}

/**
 * O prazo de cada escalado `online` sem resposta (RN-20, N15): a janela inteira (amarelo, verde e
 * folga) contada da última entrega da rodada, nunca antes da trava da rodada. Quem recebeu a
 * rodada atrasado joga com o tempo todo, e quem caiu depois de recebê-la tem folga para reenviar
 * o que mediu (CEN-37, CEN-39). Os `offline` continuam sendo esperados (C-16b) e ficam de fora.
 */
function prazosOnline(estado: EstadoJogo, rodada: Rodada): [string, number][] {
  const prazo = prazoDaRodada(estado, rodada);
  const { limiteVerdeMs, folgaRodadaMs } = estado.config;
  return rodada.escalados.flatMap((id): [string, number][] => {
    const p = estado.participacoes[id];
    if (rodada.respostas[id] !== undefined || p?.presenca !== "online") return [];
    const entrega = rodada.entregas?.[id];
    if (entrega === undefined) return [[id, prazo]];
    const janela = entrega.ultima + rodada.duracaoAmareloMs + limiteVerdeMs + folgaRodadaMs;
    return [[id, Math.max(prazo, janela)]];
  });
}

/**
 * Quando o servidor deve mandar o próximo `tique`; pode já ter passado (aí é para já). É o único
 * prazo do domínio.
 *
 * Contrato com o servidor (E3): recalcular `proximoPrazo` e reagendar o `tique` depois de
 * **todo** `reduzir` aceito, inclusive `conectou`/`desconectou`. A espera de quem caiu (D-25,
 * CEN-38) só funciona se o transporte perceber a queda bem antes do prazo da rodada; senão o
 * `tique` corta o jogador com `naoApertou` e o tempo que ele reenviar volta `respostaDuplicada`.
 */
export function proximoPrazo(estado: EstadoJogo): number | null {
  if (estado.encerrado) return null;
  const rodada = rodadaEmAndamento(estado);
  if (rodada === null) return null;
  const prazos = prazosOnline(estado, rodada).map(([, prazo]) => prazo);
  return prazos.length === 0 ? null : Math.min(...prazos);
}

/** A trava de segurança: quem está `online` e passou do prazo fica `naoApertou`. */
export function tique(estado: EstadoJogo, agora: number): Saida {
  const rodada = rodadaEmAndamento(estado);
  if (rodada === null) return { ok: true, estado, eventos: [] };
  const vencidos = prazosOnline(estado, rodada)
    .filter(([, prazo]) => agora >= prazo)
    .map(([id]): [string, Resposta] => [id, { tipo: "naoApertou" }]);
  return { ok: true, ...registrar(estado, rodada, vencidos, agora) };
}

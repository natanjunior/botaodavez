import { normalizarCodigo } from "./codigo.ts";
import { CONFIG_JOGO_PADRAO, type ConfigJogo } from "./config.ts";
import { aceitar, pedirEntrada, recusar, renomear, sair, tirarDoJogo } from "./entrada.ts";
import { chaveNome, LIMITE_NOME_JOGO, normalizarNome } from "./nome.ts";
import { podeExecutar } from "./permissoes.ts";
import { mudarPresenca } from "./presenca.ts";
import {
  desempatar,
  dividirEmpate,
  escalar,
  fecharSem,
  jogar,
  parar,
  pararRodada,
  responder,
  tique,
} from "./rodada.ts";
import type { Ator, Comando, EstadoJogo, Evento, Participacao, Rodada, Saida } from "./tipos.ts";

/** O servidor passa `nome: nomePadraoJogo(agora)`. */
export function criarJogo(p: { codigo: string; nome: string; config?: ConfigJogo }): EstadoJogo {
  return {
    codigo: p.codigo,
    nome: p.nome,
    encerrado: false,
    participacoes: {},
    escalacao: [],
    rodadas: [],
    config: p.config ?? CONFIG_JOGO_PADRAO,
  };
}

export function reduzir(estado: EstadoJogo, ator: Ator, comando: Comando, agora: number): Saida {
  if (estado.encerrado) return { ok: false, recusa: { codigo: "jogoEncerrado" } };
  if (!podeExecutar(estado, ator, comando))
    return { ok: false, recusa: { codigo: "semPermissao" } };
  switch (comando.tipo) {
    case "pedirEntrada":
      return pedirEntrada(estado, comando, agora);
    case "aceitar":
      return aceitar(estado, comando);
    case "recusar":
      return recusar(estado, comando);
    case "sair":
      return sair(estado, idDoJogador(ator), agora);
    case "tirarDoJogo":
      return tirarDoJogo(estado, comando, agora);
    case "renomear":
      return renomear(estado, idDoJogador(ator), comando);
    case "conectou":
      return mudarPresenca(estado, idDoJogador(ator), "online", agora);
    case "desconectou":
      return mudarPresenca(estado, idDoJogador(ator), "offline", agora);
    case "escalar":
      return escalar(estado, comando);
    case "jogar":
      return jogar(estado, comando, agora);
    case "parar":
      return parar(estado, agora);
    case "responder":
      return responder(estado, idDoJogador(ator), comando, agora);
    case "fecharSem":
      return fecharSem(estado, comando, agora);
    case "tique":
      return tique(estado, agora);
    case "desempatar":
      return desempatar(estado, comando, agora);
    case "dividirEmpate":
      return dividirEmpate(estado);
    case "encerrar":
      return encerrar(estado, agora);
    case "renomearJogo":
      return renomearJogo(estado, comando.nome);
  }
}

/** Para a rodada em andamento, se houver, e fecha o jogo para qualquer comando (CEN-54). */
function encerrar(estado: EstadoJogo, agora: number): Saida {
  const rodada = rodadaEmAndamento(estado);
  const parada = rodada === null ? { estado, eventos: [] } : pararRodada(estado, rodada, agora);
  const eventos: Evento[] = [...parada.eventos, { tipo: "jogoEncerrado" }];
  return { ok: true, estado: { ...parada.estado, encerrado: true }, eventos };
}

function renomearJogo(estado: EstadoJogo, entrada: string): Saida {
  const nome = normalizarNome(entrada, LIMITE_NOME_JOGO);
  if (nome === null) return { ok: false, recusa: { codigo: "nomeInvalido" } };
  return { ok: true, estado: { ...estado, nome }, eventos: [{ tipo: "jogoRenomeado", nome }] };
}

/**
 * A confirmação do apagar (CEN-55): o código do jogo, ou o nome dele, sem diferenciar maiúsculas
 * nem espaços. O apagar em si é do servidor.
 */
export function confirmaApagar(jogo: { codigo: string; nome: string }, digitado: string): boolean {
  if (normalizarCodigo(digitado) === jogo.codigo) return true;
  const nome = normalizarNome(digitado, LIMITE_NOME_JOGO);
  return nome !== null && chaveNome(nome) === chaveNome(jogo.nome);
}

/** A última rodada: em andamento ou o último resultado (CEN-44). */
export function ultimaRodada(estado: EstadoJogo): Rodada | null {
  return estado.rodadas[estado.rodadas.length - 1] ?? null;
}

export function rodadaEmAndamento(estado: EstadoJogo): Rodada | null {
  const rodada = ultimaRodada(estado);
  return rodada?.estado === "emAndamento" ? rodada : null;
}

/**
 * A participação mais recente da identidade: a de maior `pedidoEm`; no empate, a inserida
 * por último (os ids são UUIDs, então `participacoes` guarda a ordem de inserção).
 */
export function participacaoAtual(estado: EstadoJogo, identidade: string): Participacao | null {
  let atual: Participacao | null = null;
  for (const p of Object.values(estado.participacoes)) {
    if (p.identidade !== identidade) continue;
    if (atual === null || p.pedidoEm >= atual.pedidoEm) atual = p;
  }
  return atual;
}

/** Só chega aqui depois de `podeExecutar`, que já exige um jogador. */
function idDoJogador(ator: Ator): string {
  if (ator.tipo !== "jogador") throw new Error(`Comando de jogador vindo de ${ator.tipo}.`);
  return ator.participacaoId;
}

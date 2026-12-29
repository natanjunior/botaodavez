import { normalizarCodigo } from "./codigo.ts";
import { CONFIG_JOGO_PADRAO, type ConfigJogo } from "./config.ts";
import { rodadaEmAndamento } from "./consultas.ts";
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
  registrarEntrega,
  responder,
  tique,
} from "./rodada.ts";
import type { Ator, Comando, EstadoJogo, Evento, Saida } from "./tipos.ts";

/** O servidor passa `nome: nomePadraoJogo(agora)`. */
export function criarJogo(p: {
  codigo: string;
  nome: string;
  config?: Readonly<ConfigJogo>;
}): EstadoJogo {
  return {
    codigo: p.codigo,
    nome: p.nome,
    encerrado: false,
    participacoes: {},
    escalacao: [],
    rodadas: [],
    // Cópia: o estado nunca divide o objeto de configuração com outro jogo.
    config: { ...(p.config ?? CONFIG_JOGO_PADRAO) },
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
    case "conectou": {
      const id = idDoJogador(ator);
      const saida = mudarPresenca(estado, id, "online", agora);
      return saida.ok ? { ...saida, estado: registrarEntrega(saida.estado, id, agora) } : saida;
    }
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

/** Só chega aqui depois de `podeExecutar`, que já exige um jogador. */
function idDoJogador(ator: Ator): string {
  if (ator.tipo !== "jogador") throw new Error(`Comando de jogador vindo de ${ator.tipo}.`);
  return ator.participacaoId;
}

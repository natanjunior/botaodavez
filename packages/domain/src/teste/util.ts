import { criarJogo, reduzir } from "../jogo.ts";
import type { Ator, Comando, DadosAvatar, EstadoJogo, Resposta, Saida } from "../tipos.ts";

/** Aleatório falso: devolve os valores da lista, um por chamada. */
export function sequencia(valores: readonly number[]): () => number {
  let proximo = 0;
  return () => {
    const valor = valores[proximo];
    if (valor === undefined) throw new Error("A sequência de valores acabou.");
    proximo += 1;
    return valor;
  };
}

// Atores
export const SISTEMA: Ator = { tipo: "sistema" };
export const ORGANIZADOR: Ator = { tipo: "organizador" };
export function jogador(participacaoId: string): Ator {
  return { tipo: "jogador", participacaoId };
}

export const base = { codigo: "K7M4Q", nome: "Natal 2026" };

// Respostas
export function t(ms: number): Resposta {
  return { tipo: "tempo", ms };
}
export const Q: Resposta = { tipo: "queimou" };
export const N: Resposta = { tipo: "naoApertou" };

function avatarPadrao(nome: string): DadosAvatar {
  return { estilo: "fun-emoji", semente: nome };
}

// Comandos: um criador por comando
export function pedir(
  participacaoId: string,
  identidade: string,
  nome: string,
  opcoes: { organizador?: boolean; avatar?: DadosAvatar } = {},
): Comando {
  return {
    tipo: "pedirEntrada",
    participacaoId,
    identidade,
    nome,
    avatar: opcoes.avatar ?? avatarPadrao(nome),
    organizador: opcoes.organizador ?? false,
  };
}
export function aceitar(participacaoId: string): Comando {
  return { tipo: "aceitar", participacaoId };
}
export function recusar(participacaoId: string): Comando {
  return { tipo: "recusar", participacaoId };
}
export function sair(): Comando {
  return { tipo: "sair" };
}
export function tirarDoJogo(participacaoId: string): Comando {
  return { tipo: "tirarDoJogo", participacaoId };
}
export function renomear(nome: string, avatar: DadosAvatar = avatarPadrao(nome)): Comando {
  return { tipo: "renomear", nome, avatar };
}
export function escalar(participacaoIds: string[]): Comando {
  return { tipo: "escalar", participacaoIds };
}
export function jogar(rodadaId: string, sorteio: number): Comando {
  return { tipo: "jogar", rodadaId, sorteio };
}
export function parar(): Comando {
  return { tipo: "parar" };
}
export function responder(rodadaId: string, resposta: Resposta): Comando {
  return { tipo: "responder", rodadaId, resposta };
}
export function fecharSem(participacaoId: string): Comando {
  return { tipo: "fecharSem", participacaoId };
}
export function desempatar(rodadaId: string, sorteio: number): Comando {
  return { tipo: "desempatar", rodadaId, sorteio };
}
export function dividirEmpate(): Comando {
  return { tipo: "dividirEmpate" };
}
export function encerrar(): Comando {
  return { tipo: "encerrar" };
}
export function renomearJogo(nome: string): Comando {
  return { tipo: "renomearJogo", nome };
}
export function conectou(): Comando {
  return { tipo: "conectou" };
}
export function desconectou(): Comando {
  return { tipo: "desconectou" };
}
export function tique(): Comando {
  return { tipo: "tique" };
}

/** Devolve o estado, ou lança erro com a recusa. */
export function ok(saida: Saida): EstadoJogo {
  if (!saida.ok) throw new Error(`Recusado: ${JSON.stringify(saida.recusa)}`);
  return saida.estado;
}

/** Aplica os passos em sequência com `ok`. */
export function aplicar(estado: EstadoJogo, passos: [Ator, Comando, number][]): EstadoJogo {
  return passos.reduce(
    (atual, [ator, comando, agora]) => ok(reduzir(atual, ator, comando, agora)),
    estado,
  );
}

/** Jogo com essas participações `ativo` e `online`; identidade `id-<id>`, nome `"ana"` → `"Ana"`. */
export function jogoCom(ids: string[], agora = 0): EstadoJogo {
  return aplicar(
    criarJogo(base),
    ids.flatMap((id): [Ator, Comando, number][] => [
      [SISTEMA, pedir(id, `id-${id}`, id.charAt(0).toUpperCase() + id.slice(1)), agora],
      [ORGANIZADOR, aceitar(id), agora],
    ]),
  );
}

/**
 * Uma rodada completa: escala quem está em `respostas` (nessa ordem), joga e cada um responde.
 * O sorteio 0.45 dá 2400 ms de amarelo; as respostas chegam depois do amarelo e do verde
 * inteiros, para qualquer tempo passar no anti-trapaça (S-05).
 */
export function disputar(
  estado: EstadoJogo,
  rodadaId: string,
  respostas: Record<string, Resposta>,
  agora = 0,
): EstadoJogo {
  return aplicar(estado, [
    [ORGANIZADOR, escalar(Object.keys(respostas)), agora],
    [ORGANIZADOR, jogar(rodadaId, 0.45), agora],
    ...Object.entries(respostas).map(([id, resposta]): [Ator, Comando, number] => [
      jogador(id),
      responder(rodadaId, resposta),
      agora + 12_400,
    ]),
  ]);
}

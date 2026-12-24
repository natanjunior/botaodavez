import type { Ator, Comando, EstadoJogo, TipoComando } from "./tipos.ts";

/** O servidor fala pelo visitante e pelo relógio. */
const DO_SISTEMA: ReadonlySet<TipoComando> = new Set(["pedirEntrada", "tique"]);

/** A mesa. Não responde: para jogar, o organizador entra pelo celular (RN-01). */
const DO_ORGANIZADOR: ReadonlySet<TipoComando> = new Set([
  "aceitar",
  "recusar",
  "tirarDoJogo",
  "escalar",
  "jogar",
  "parar",
  "fecharSem",
  "desempatar",
  "dividirEmpate",
  "encerrar",
  "renomearJogo",
]);

const DE_PRESENCA: ReadonlySet<TipoComando> = new Set(["conectou", "desconectou"]);

/** Sempre sobre si mesmo: nenhum destes comandos tem campo de alvo. */
const DO_JOGADOR_ATIVO: ReadonlySet<TipoComando> = new Set([
  "responder",
  "sair",
  "renomear",
  ...DE_PRESENCA,
]);

export function podeExecutar(estado: EstadoJogo, ator: Ator, comando: Comando): boolean {
  switch (ator.tipo) {
    case "sistema":
      return DO_SISTEMA.has(comando.tipo);
    case "organizador":
      return DO_ORGANIZADOR.has(comando.tipo);
    case "jogador": {
      const estadoParticipacao = estado.participacoes[ator.participacaoId]?.estado;
      if (estadoParticipacao === "ativo") return DO_JOGADOR_ATIVO.has(comando.tipo);
      if (estadoParticipacao === "pendente") return DE_PRESENCA.has(comando.tipo);
      return false;
    }
  }
}

import { useSyncExternalStore } from "react";
import { armazenamentoSeguro } from "../aparelho/armazenamento.ts";
import { CHAVE_SESSAO } from "./constantesSessao.ts";
import { criarSessao, type EstadoSessao, type Sessao } from "./sessao.ts";

/** A sessão desta página: uma só, criada na primeira chamada. */
let daPagina: Sessao | null = null;
/**
 * O SAIR de outra aba apagou a chave `bdv:sessao`: esta aba mostra `sem` na hora, mesmo antes de
 * o cliente do Auth perceber. Volta a `false` quando a própria sessão chega a `sem`.
 */
let saiuEmOutraAba = false;
const ouvintesDaAba = new Set<() => void>();
const SEM: EstadoSessao = { tipo: "sem" };

export function sessaoDaPagina(): Sessao {
  daPagina ??= criarSessao({
    url: import.meta.env.VITE_URL_SUPABASE || window.location.origin,
    chavePublica: import.meta.env.VITE_CHAVE_PUBLICA_SUPABASE || undefined,
    armazenamento: armazenamentoSeguro(),
  });
  return daPagina;
}

/** Só para os testes: `null` volta a criar a real na próxima chamada. */
export function trocarSessaoDaPagina(s: Sessao | null): void {
  daPagina = s;
  saiuEmOutraAba = false;
}

function aoMudarArmazenamento(evento: StorageEvent) {
  if (evento.key !== CHAVE_SESSAO || evento.newValue !== null || saiuEmOutraAba) return;
  saiuEmOutraAba = true;
  // O cliente do Auth ainda tem a sessão na memória: o SAIR daqui larga o JWT também.
  sessaoDaPagina()
    .sair()
    .catch(() => {});
  for (const ouvinte of [...ouvintesDaAba]) ouvinte();
}

function assinar(ouvinte: () => void): () => void {
  const parar = sessaoDaPagina().assinar(ouvinte);
  if (ouvintesDaAba.size === 0) window.addEventListener("storage", aoMudarArmazenamento);
  ouvintesDaAba.add(ouvinte);
  return () => {
    parar();
    ouvintesDaAba.delete(ouvinte);
    if (ouvintesDaAba.size === 0) window.removeEventListener("storage", aoMudarArmazenamento);
  };
}

function lerEstado(): EstadoSessao {
  const estado = sessaoDaPagina().estado();
  if (!saiuEmOutraAba) return estado;
  if (estado.tipo === "sem") {
    // A sessão já sabe: um login novo nesta aba volta a valer.
    saiuEmOutraAba = false;
    return estado;
  }
  return SEM;
}

/** O estado da sessão da página, para o React. */
export function useSessao(): EstadoSessao {
  return useSyncExternalStore(assinar, lerEstado);
}

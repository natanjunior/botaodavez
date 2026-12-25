// Sem nenhum import: o `conexao/ola.ts` do celular importa este arquivo estático, sem puxar o auth-js.

/** A chave do `localStorage` onde o auth-js guarda a sessão do organizador. */
export const CHAVE_SESSAO = "bdv:sessao";

/** Prazo para ler o JWT no `ola` (abaixo dos 5 s do `PRAZO_OLA_MS`). */
export const PRAZO_JWT_MS = 3000;

/** Prazo de cada pedido à API dos jogos e da renovação da sessão. */
export const PRAZO_API_MS = 10_000;

/** O servidor em memória do e2e (`e2e/servidor-e2e.ts`) e quem fala com ele. */

export const PORTA_E2E = 8788;
export const SERVIDOR_E2E = "http://localhost:8788";
export const WS_E2E = "ws://localhost:8788";
/** O `preview` do app, que passa `/api` e `/ws` para o servidor do e2e. */
export const ORIGEM_E2E = "http://localhost:4173";
/** Não é um JWT de verdade: o `verificarJwt` do servidor do e2e só aceita este texto. */
export const JWT_E2E = "jwt-de-teste-do-e2e";
export const ORGANIZADOR_E2E = "org-e2e";

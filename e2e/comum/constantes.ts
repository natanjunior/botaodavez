/** O servidor em memória do e2e (`e2e/servidor-e2e.ts`) e quem fala com ele. */

export const PORTA_E2E = 8788;
export const SERVIDOR_E2E = "http://localhost:8788";
export const WS_E2E = "ws://localhost:8788";
/** O `preview` do app, que passa `/api` e `/ws` para o servidor do e2e. */
export const ORIGEM_E2E = "http://localhost:4173";
/** O endereço do app como o telão o mostra, sem o protocolo (DT-13). */
export const HOST_WEB_E2E = "localhost:4173";
export const ORGANIZADOR_E2E = "org-e2e";

const base64url = (valor: unknown) => Buffer.from(JSON.stringify(valor)).toString("base64url");

/**
 * Um JWT bem formado sem assinatura que valha (`alg: none`, assinatura `e2e`): o `verificarJwt` do
 * servidor do e2e só compara o texto, e o `auth-js` do navegador pode ler o `exp` do
 * `access_token`. Montado aqui, nunca escrito por extenso.
 */
export const JWT_E2E = [
  base64url({ typ: "JWT", alg: "none" }),
  base64url({
    sub: ORGANIZADOR_E2E,
    exp: 4102444800,
    iat: 1767225600,
    aud: "authenticated",
    role: "authenticated",
  }),
  "e2e",
].join(".");

/** A conta do organizador que o falso do Auth (`e2e/comum/falsoAuth.ts`) aceita. */
export const EMAIL_E2E = "organizador@e2e.teste";
export const SENHA_E2E = "senha-do-e2e";
/** A chave pública do build do e2e; o falso do Auth não a confere (não é segredo). */
export const CHAVE_PUBLICA_E2E = "chave-publica-do-e2e";

/**
 * As metas de 10 (D-93) com a folga do CI: o runner do GitHub é mais lento que um celular, então
 * cada prazo dos testes é a meta mais 1,5 s.
 */
export const FOLGA_CI_MS = 1500;
/** Presença visível na mesa (OFFLINE com "visto por último") em menos de 3 s. */
export const PRAZO_PRESENCA_MS = 3000 + FOLGA_CI_MS;
/** O celular reconecta ("Reconectando…" some) em menos de 5 s depois de a rede voltar. */
export const PRAZO_RECONEXAO_MS = 5000 + FOLGA_CI_MS;

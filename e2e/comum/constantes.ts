/** O servidor em memória do e2e (`e2e/servidor-e2e.ts`) e quem fala com ele. */

/**
 * As portas são as de sempre; `BDV_E2E_PORTAS="9788,5173,5174"` (servidor, app, vitrine) troca as
 * três, para dois worktrees rodarem o e2e ao mesmo tempo sem um testar o build do outro.
 */
const [portaServidor, portaWeb, portaVitrine] = (process.env.BDV_E2E_PORTAS ?? "8788,4173,4174")
  .split(",")
  .map(Number);
export const PORTA_E2E = portaServidor ?? 8788;
export const PORTA_WEB_E2E = portaWeb ?? 4173;
export const PORTA_VITRINE_E2E = portaVitrine ?? 4174;
export const SERVIDOR_E2E = `http://localhost:${PORTA_E2E}`;
export const WS_E2E = `ws://localhost:${PORTA_E2E}`;
/** O `preview` do app, que passa `/api` e `/ws` para o servidor do e2e. */
export const ORIGEM_E2E = `http://localhost:${PORTA_WEB_E2E}`;
/** O endereço do app como o telão o mostra, sem o protocolo (DT-13). */
export const HOST_WEB_E2E = `localhost:${PORTA_WEB_E2E}`;
/** O `preview` da vitrine. */
export const VITRINE_E2E = `http://localhost:${PORTA_VITRINE_E2E}/`;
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

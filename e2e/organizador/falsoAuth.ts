/**
 * O Auth do Supabase falso do e2e da mesa: o `auth-js` do navegador fala com `/auth/v1` da própria
 * origem, e este `route` responde antes do proxy do `preview` (que iria a um `127.0.0.1:54321`
 * que não está de pé no CI). Fica no **contexto**, não na página: vale para toda aba, inclusive a
 * aba nova ou reaberta da mesa.
 */
import type { BrowserContext, Route } from "@playwright/test";
import { EMAIL_E2E, JWT_E2E, ORGANIZADOR_E2E, SENHA_E2E } from "../jogador/constantes.ts";

export type FalsoAuth = {
  /** A query de cada `POST /logout` recebido (ex.: `scope=local`), na ordem. */
  logouts: string[];
};

/** Um falso por contexto: instalar de novo devolve o mesmo, sem outro `route`. */
const instalados = new WeakMap<BrowserContext, FalsoAuth>();

function sessao() {
  const agora = Math.floor(Date.now() / 1000);
  return {
    access_token: JWT_E2E,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: agora + 3600,
    refresh_token: "refresh-do-e2e",
    user: {
      id: ORGANIZADOR_E2E,
      email: EMAIL_E2E,
      aud: "authenticated",
      role: "authenticated",
      app_metadata: {},
      user_metadata: {},
      created_at: new Date((agora - 86_400) * 1000).toISOString(),
    },
  };
}

/** Marca toda resposta do falso: o teste confere que nenhum `/auth/v1` passou do navegador. */
export const CABECALHO_FALSO = "x-bdv-falso-auth";

function json(route: Route, status: number, corpo: unknown) {
  return route.fulfill({
    status,
    contentType: "application/json",
    headers: { [CABECALHO_FALSO]: "1" },
    body: JSON.stringify(corpo),
  });
}

function credenciaisCertas(corpo: string | null): boolean {
  try {
    const { email, password } = JSON.parse(corpo ?? "") as { email?: unknown; password?: unknown };
    return email === EMAIL_E2E && password === SENHA_E2E;
  } catch {
    return false;
  }
}

export async function instalarFalsoAuth(contexto: BrowserContext): Promise<FalsoAuth> {
  const existente = instalados.get(contexto);
  if (existente !== undefined) return existente;
  const falso: FalsoAuth = { logouts: [] };
  instalados.set(contexto, falso);

  await contexto.route("**/auth/v1/**", async (route) => {
    const pedido = route.request();
    const url = new URL(pedido.url());
    const caminho = url.pathname.replace(/^.*\/auth\/v1/, "");
    const metodo = pedido.method();

    if (metodo === "POST" && caminho === "/token") {
      const tipo = url.searchParams.get("grant_type");
      if (tipo === "password") {
        if (credenciaisCertas(pedido.postData())) return json(route, 200, sessao());
        return json(route, 400, {
          error: "invalid_grant",
          error_description: "Invalid login credentials",
          code: "invalid_credentials",
        });
      }
      if (tipo === "refresh_token") return json(route, 200, sessao());
    }
    if (metodo === "POST" && caminho.startsWith("/logout")) {
      falso.logouts.push(url.search.replace(/^\?/, ""));
      return route.fulfill({ status: 204, headers: { [CABECALHO_FALSO]: "1" }, body: "" });
    }
    // qualquer outro caminho é algo que o app passou a pedir e o falso não conhece: falha alto
    return json(route, 404, { error: "nao_encontrado", caminho: `${metodo} ${caminho}` });
  });
  return falso;
}

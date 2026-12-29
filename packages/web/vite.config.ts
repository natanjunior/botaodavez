import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Plugin, UserConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { configDefaults, defineConfig } from "vitest/config";
import { OPCOES_PWA } from "./pwa.config.ts";

/**
 * Com light-dark() nativo, um bloco de outro tom (data-corpo) vale em qualquer lugar da página; a
 * versão traduzida para navegador antigo resolve o tom uma vez só, na raiz.
 */
export const ALVO_CSS = ["chrome123", "firefox120", "safari17.5"];

/**
 * O servidor por trás de `/api` e `/ws`, no dev e no preview; o e2e aponta para o servidor em
 * memória (`BDV_PROXY`). Sem `changeOrigin`: o `Origin` do navegador passa como está.
 */
const ALVO = process.env.BDV_PROXY ?? "http://localhost:8787";
/**
 * O Auth do Supabase (local por padrão; `BDV_PROXY_AUTH` troca). O e2e intercepta `/auth/v1` no
 * navegador, antes de chegar a este proxy. A chave é `/auth/v1`, não `/auth`: o Vite casa por
 * prefixo, e `/authk` (o código `AUTHK` em minúsculas, letras do `ALFABETO_CODIGO`) iria para o
 * Supabase.
 */
const ALVO_AUTH = process.env.BDV_PROXY_AUTH ?? "http://127.0.0.1:54321";
const PROXY = { "/api": ALVO, "/ws": { target: ALVO, ws: true }, "/auth/v1": ALVO_AUTH };

/**
 * As rotas do Auth que o login usa (`sessao.ts`: `signInWithPassword` e `refreshSession` vão ao
 * `token`, `signOut` ao `logout`), mais `user` (o próprio usuário, pelo JWT dele) e `settings`
 * (público). O resto do Auth (o `admin/**` e o `invite`, que pedem a chave de serviço, o `signup`)
 * não passa pelo proxy: com `--host` (o `pnpm local`) qualquer aparelho da rede chegaria nele.
 */
const ROTAS_DO_LOGIN = new Set([
  "/auth/v1/token",
  "/auth/v1/logout",
  "/auth/v1/user",
  "/auth/v1/settings",
]);

/**
 * Grafias que um parser trata diferente de outro (`..`, ponto, barra, `#`, `?` e `%` codificados,
 * barra invertida): com elas no caminho cru, o Kong chegava ao admin por um caminho que parecia
 * outro (`/auth/v1/x%23/../admin/users`).
 */
const GRAFIA_AMBIGUA = /\.\.|%2e|%2f|%5c|%23|%3f|%25|\\/i;

/**
 * Um pedido que o proxy `/auth/v1` pegaria (o Vite casa por prefixo) só passa com o caminho cru,
 * antes do `?`, igual a uma das `ROTAS_DO_LOGIN`. Fora do `/auth/v1`, passa.
 */
export function rotaDoAuthPermitida(url: string | undefined): boolean {
  const cru = url ?? "";
  if (!cru.startsWith("/auth/v1")) return true;
  const caminho = cru.split("?")[0] ?? "";
  return !GRAFIA_AMBIGUA.test(caminho) && ROTAS_DO_LOGIN.has(caminho);
}

function recusarForaDoLogin(req: IncomingMessage, res: ServerResponse, proximo: () => void): void {
  if (rotaDoAuthPermitida(req.url)) {
    proximo();
    return;
  }
  res.statusCode = 403;
  res.end();
}

/** Registrado antes dos middlewares do Vite (proxy incluído), no dev e no preview. */
export function limitarAuthAoLogin(): Plugin {
  return {
    name: "bdv-limitar-auth-ao-login",
    configureServer(servidor) {
      servidor.middlewares.use(recusarForaDoLogin);
    },
    configurePreviewServer(servidor) {
      servidor.middlewares.use(recusarForaDoLogin);
    },
  };
}

/*
 * Caminhos pelo `import.meta.dirname`, e não `new URL(..., import.meta.url)`: o teste deste
 * arquivo roda no jsdom, cujo `URL` global o `fileURLToPath` recusa.
 */
const AQUI = import.meta.dirname;

/**
 * Com `--host`, o `/@fs/` do dev serviria qualquer arquivo do monorepo para a rede (a chave
 * privada em `supabase/signing_keys.json`, os `.env`). O web só precisa dele, do domain (código
 * fonte, pelo `workspace:*`) e das dependências (o pnpm as guarda no `node_modules` da raiz).
 */
const ARQUIVOS: NonNullable<UserConfig["server"]>["fs"] = {
  allow: [AQUI, join(AQUI, "..", "domain"), join(AQUI, "..", "..", "node_modules")],
  // o padrão do Vite 8 (repetido: a lista daqui substitui a dele) e o Supabase local
  deny: [
    ".env",
    ".env.*",
    "*.{crt,pem,key,p12,pfx,cer,der}",
    ".npmrc",
    ".yarnrc.yml",
    "**/.git/**",
    "**/signing_keys.json",
    "**/supabase/**",
  ],
};

export default defineConfig({
  // o PWA só aqui: a vitrine (vite.vitrine.config.ts) sai sem plugin e sem SW
  plugins: [limitarAuthAoLogin(), react(), tailwindcss(), VitePWA(OPCOES_PWA)],
  resolve: { alias: { "@": join(AQUI, "src") } },
  build: { cssTarget: ALVO_CSS },
  server: { proxy: PROXY, fs: ARQUIVOS },
  preview: { proxy: PROXY },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/teste/preparar.ts"],
    // o módulo virtual do plugin não existe fora do build: o teste usa um falso que guarda as opções
    alias: {
      "virtual:pwa-register": join(AQUI, "src", "teste", "pwaRegisterFalso.ts"),
    },
    // o exclude substitui o padrão, por isso repete o configDefaults
    exclude: [...configDefaults.exclude, "src/**/*.integracao.test.ts"],
  },
});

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
 * `/auth/v1/admin/**` é a API de administração do Auth (criar e apagar contas com a chave de
 * serviço). O login não a usa, e com `--host` (o `pnpm local`) qualquer aparelho da rede chegaria
 * nela pelo proxy. O caminho é comparado depois de decodificado e normalizado (`%61dmin`, `//`,
 * `./`, maiúsculas), e um caminho que não decodifica também é recusado.
 */
export function rotaDeAdminDoAuth(url: string | undefined): boolean {
  let caminho = (url ?? "").split(/[?#]/)[0] ?? "";
  try {
    for (let i = 0; i < 3; i++) caminho = decodeURIComponent(caminho);
    caminho = new URL(caminho.replaceAll("\\", "/").replace(/\/{2,}/g, "/"), "http://x").pathname;
  } catch {
    return true;
  }
  return /^\/auth\/v1\/admin(\/|$)/i.test(caminho);
}

function recusarAdminDoAuth(req: IncomingMessage, res: ServerResponse, proximo: () => void): void {
  if (!rotaDeAdminDoAuth(req.url)) {
    proximo();
    return;
  }
  res.statusCode = 403;
  res.end();
}

/** Registrado antes dos middlewares do Vite (proxy incluído), no dev e no preview. */
export function bloquearAdminDoAuth(): Plugin {
  return {
    name: "bdv-bloquear-admin-do-auth",
    configureServer(servidor) {
      servidor.middlewares.use(recusarAdminDoAuth);
    },
    configurePreviewServer(servidor) {
      servidor.middlewares.use(recusarAdminDoAuth);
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
  plugins: [bloquearAdminDoAuth(), react(), tailwindcss(), VitePWA(OPCOES_PWA)],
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

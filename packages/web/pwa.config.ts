import type { ManifestOptions, VitePWAOptions } from "vite-plugin-pwa";

/**
 * O manifesto do app (spec E6 §6.4). As cores repetem tokens de `tokens.css` (The Token Rule,
 * conferida no `regraDosTokens.test.ts`): `#2c2e32` é o `--chumbo-fundo`.
 */
export const MANIFESTO: Partial<ManifestOptions> = {
  name: "Botão da Vez",
  short_name: "Botão da Vez",
  lang: "pt-BR",
  description: "Jogo de reflexo para decidir de quem é a vez.",
  start_url: "/",
  scope: "/",
  display: "standalone",
  // sem `orientation` (spec): o app fica na posição em que a pessoa segura o aparelho
  background_color: "#2c2e32",
  theme_color: "#2c2e32",
  icons: [
    { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
    { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
    {
      src: "maskable-icon-512x512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    },
  ],
};

/**
 * O plugin do PWA: o SW guarda só o que o build gera (nenhuma rota de runtime), e `/api`, `/ws` e
 * `/auth/v1` nunca caem no `navigateFallback` (vão sempre à rede). O SW novo espera a página
 * (`skipWaiting: false`, `registerType: "prompt"`); o registro é do `aparelho/pwa.ts`
 * (`injectRegister: false`), só no build de produção (`devOptions.enabled: false`).
 */
export const OPCOES_PWA: Partial<VitePWAOptions> = {
  registerType: "prompt",
  injectRegister: false,
  manifest: MANIFESTO,
  includeAssets: ["favicon.ico", "apple-touch-icon-180x180.png", "icone.svg"],
  workbox: {
    globPatterns: ["**/*.{js,css,html,woff2,svg,png,ico}"],
    navigateFallback: "/index.html",
    navigateFallbackDenylist: [/^\/api\//, /^\/ws\//, /^\/auth\/v1\//],
    runtimeCaching: [],
    clientsClaim: true,
    skipWaiting: false,
    cleanupOutdatedCaches: true,
  },
  devOptions: { enabled: false },
};

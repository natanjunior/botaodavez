// Os ícones do app saem do `public/icone.svg` (spec E6 §6.4), gerados uma vez com
// `pnpm dlx @vite-pwa/assets-generator@2.0.0` dentro de `packages/web` e commitados.
// Objeto puro, sem import, para o `pnpm dlx` não precisar resolver módulos. O fundo é o
// `--chumbo-fundo` (The Token Rule). `padding: 0`: o SVG já tem fundo cheio e área segura própria.
export default {
  headLinkOptions: { preset: "2023" },
  preset: {
    transparent: { sizes: [64, 192, 512], favicons: [[48, "favicon.ico"]] },
    maskable: { sizes: [512], padding: 0, resizeOptions: { background: "#2c2e32" } },
    apple: { sizes: [180], padding: 0, resizeOptions: { background: "#2c2e32" } },
  },
  images: ["public/icone.svg"],
};

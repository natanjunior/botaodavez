import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

/**
 * O react-dom tem a regex /\u0000|\uFFFD/g e o minificador a grava com o caractere de
 * verdade, que o publicador de artefatos recusa. Troca por escapes de JS (mesmo significado).
 */
function escapaCaracteresInvalidos(): Plugin {
  return {
    name: "vitrine-escapa-caracteres-invalidos",
    enforce: "post",
    generateBundle: {
      order: "post",
      handler(_opcoes, bundle) {
        for (const arquivo of Object.values(bundle)) {
          if (arquivo.type === "asset" && arquivo.fileName.endsWith(".html")) {
            arquivo.source = String(arquivo.source)
              .replaceAll("\uFFFD", "\\uFFFD")
              .replaceAll("\u0000", "\\u0000");
          }
        }
      },
    },
  };
}

/** A vitrine sai em um arquivo só, sem chamada externa, para virar artefato. */
export default defineConfig({
  root: "vitrine",
  plugins: [react(), tailwindcss(), viteSingleFile(), escapaCaracteresInvalidos()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: {
    outDir: "../dist-vitrine",
    emptyOutDir: true,
    // Com light-dark() nativo as placas clara e escura convivem na mesma página; a versão
    // traduzida para navegador antigo resolve o tom uma vez só, na raiz.
    cssTarget: ["chrome123", "firefox120", "safari17.5"],
  },
});

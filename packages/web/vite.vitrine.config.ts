import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

/** A vitrine sai em um arquivo só, sem chamada externa, para virar artefato. */
export default defineConfig({
  root: "vitrine",
  plugins: [react(), tailwindcss(), viteSingleFile()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  build: {
    outDir: "../dist-vitrine",
    emptyOutDir: true,
    // Com light-dark() nativo as placas clara e escura convivem na mesma página; a versão
    // traduzida para navegador antigo resolve o tom uma vez só, na raiz.
    cssTarget: ["chrome123", "firefox120", "safari17.5"],
  },
});

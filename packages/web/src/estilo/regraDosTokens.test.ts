import { globSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { MANIFESTO } from "../../pwa.config.ts";
import { cor } from "./corDoToken.ts";

/**
 * The Token Rule (spec E6 §6.4): toda cor que sai do CSS (theme-color, manifesto, ícone) repete um
 * token de `tokens.css`, com o nome esperado.
 */
const CORES_ESPERADAS: Record<string, string> = {
  "#2c2e32": "--chumbo-fundo",
  "#3a3d41": "--chumbo-corpo",
  "#7d8186": "--chumbo-linha",
  "#ff4f00": "--tecla-laranja",
  "#bfaa88": "--bege-fundo",
};

const html = readFileSync("index.html", "utf8");
const FONTES = {
  "index.html": html,
  manifesto: JSON.stringify(MANIFESTO),
  "pwa-assets.config.js": readFileSync("pwa-assets.config.js", "utf8"),
  "public/icone.svg": readFileSync("public/icone.svg", "utf8"),
};

test("theme-color, manifesto, config dos ícones e SVG do ícone só usam tokens", () => {
  for (const [fonte, texto] of Object.entries(FONTES)) {
    const hexes = [...texto.matchAll(/#[0-9a-fA-F]{6}\b/g)].map(([hex]) => hex.toLowerCase());
    expect(hexes.length, fonte).toBeGreaterThan(0);
    for (const hex of hexes) {
      const token = CORES_ESPERADAS[hex];
      if (token === undefined) throw new Error(`${fonte}: ${hex} não é um token esperado`);
      // os tokens base valem igual nos dois corpos
      expect(cor(token, "bege"), `${fonte}: ${hex} = ${token}`).toBe(hex);
    }
    // e nada de cor curta (#fff) ou de função (rgb(), hsl()) escapando do teste
    expect(texto.match(/#[0-9a-fA-F]{3,4}\b|\b(?:rgba?|hsla?)\(/g) ?? [], fonte).toEqual([]);
  }
});

/**
 * The Rodada Rule: as cores da rodada só aparecem no botão e nos sinais. O confete da vitória
 * também as usa, e o dourado fica nas mensagens do display ("ANA VENCEU!") e no
 * nome de quem tem mais vitórias.
 */
const SO_BOTAO_E_SINAIS = ["src/componentes/BotaoRodada.css", "src/componentes/Sinal.css"];
const E_O_CONFETE = [...SO_BOTAO_E_SINAIS, "src/jogador/Confete.tsx"];
const CORES_DA_RODADA: readonly { familia: string; podem: readonly string[] }[] = [
  { familia: "--amarelo", podem: E_O_CONFETE },
  { familia: "--verde", podem: E_O_CONFETE },
  { familia: "--vermelho", podem: E_O_CONFETE },
  { familia: "--azul-vitoria", podem: SO_BOTAO_E_SINAIS },
  {
    familia: "--dourado",
    // as mensagens do display e o nome de quem tem mais vitórias no PLACAR (R2 §6.7)
    podem: [
      ...E_O_CONFETE,
      "src/componentes/DisplayMensagem.css",
      "src/organizador/bloco-placar.css",
    ],
  },
];

test("cores da rodada, com o azul da vitória, só no botão e nos sinais", () => {
  const arquivos = globSync("{src,vitrine}/**/*.{css,ts,tsx}")
    .map((arquivo) => arquivo.replaceAll("\\", "/"))
    .filter((arquivo) => !arquivo.includes(".test.") && arquivo !== "src/estilo/tokens.css");
  expect(arquivos.length).toBeGreaterThan(50);
  const fora = CORES_DA_RODADA.flatMap(({ familia, podem }) => {
    const uso = new RegExp(`(?<![\\w-])${familia}(?:-brilho|-sombra)?(?![\\w-])`);
    return arquivos
      .filter((arquivo) => !podem.includes(arquivo))
      .filter((arquivo) => uso.test(readFileSync(arquivo, "utf8").replace(/\/\*[\s\S]*?\*\//g, "")))
      .map((arquivo) => `${arquivo}: ${familia}`);
  });
  expect(fora).toEqual([]);
  // O azul da vitória existe nos dois corpos e é usado pelo botão.
  expect(cor("--azul-vitoria", "bege")).toBe(cor("--azul-vitoria", "chumbo"));
  expect(readFileSync("src/componentes/BotaoRodada.css", "utf8")).toContain("var(--azul-vitoria)");
});

test("theme-color claro e escuro seguem o fundo", () => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const tema = (esquema: string) =>
    doc
      .querySelector(`meta[name="theme-color"][media="(prefers-color-scheme: ${esquema})"]`)
      ?.getAttribute("content");
  expect(tema("light")).toBe(cor("--bege-fundo", "bege"));
  expect(tema("light")).toBe("#bfaa88");
  expect(tema("dark")).toBe(cor("--chumbo-fundo", "bege"));
  expect(tema("dark")).toBe("#2c2e32");
});

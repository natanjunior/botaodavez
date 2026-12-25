import { readFileSync } from "node:fs";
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

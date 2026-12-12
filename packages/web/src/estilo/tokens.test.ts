import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { contraste } from "./contraste.ts";

type Tema = "claro" | "escuro";

const css = readFileSync("src/estilo/tokens.css", "utf8");

function cor(token: string, tema: Tema): string {
  const escapado = token.replace(/[-]/g, "\\-");
  const casa = new RegExp(`${escapado}:\\s*([^;]+);`).exec(css);
  const valor = casa?.[1]?.trim();
  if (!valor) throw new Error(`Token ausente em tokens.css: ${token}`);
  const dupla = /^light-dark\(\s*(#[0-9a-fA-F]{6})\s*,\s*(#[0-9a-fA-F]{6})\s*\)$/.exec(valor);
  const escolhida = dupla ? dupla[tema === "claro" ? 1 : 2] : valor;
  if (!escolhida || !/^#[0-9a-fA-F]{6}$/.test(escolhida)) {
    throw new Error(`Valor não é cor #rrggbb em ${token}: ${valor}`);
  }
  return escolhida;
}

const PARES = [
  ["--tinta", "--corpo-baixo", 4.5],
  ["--tinta", "--corpo-alto", 4.5],
  ["--tinta-suave", "--corpo-baixo", 4.5],
  ["--tinta-suave", "--corpo-alto", 4.5],
  ["--tecla-tinta", "--tecla", 4.5],
  ["--acento-tinta", "--acento", 4.5],
  ["--segmento", "--display", 4.5],
  ["--display-tinta", "--display", 4.5],
  ["--botao-tinta-escura", "--amarelo", 3],
  ["--botao-tinta-escura", "--verde", 3],
  ["--botao-tinta-escura", "--dourado", 3],
  ["--botao-tinta-clara", "--vermelho", 3],
  ["--botao-tinta-clara", "--neutro", 3],
  ["--botao-tinta-clara", "--vermelho-brilho", 3],
  ["--botao-tinta-clara", "--neutro-brilho", 3],
  ["--botao-tinta-escura", "--amarelo-sombra", 3],
  ["--botao-tinta-escura", "--verde-sombra", 3],
  ["--botao-tinta-escura", "--dourado-sombra", 3],
  ["--foco", "--fundo", 3],
  ["--foco", "--corpo-alto", 3],
  ["--foco", "--corpo-baixo", 3],
  ["--led-online", "--led-soquete", 3],
  ["--led-ambar", "--led-soquete", 3],
  ["--led-contorno", "--led-soquete", 3],
] as const;

test.each(PARES)("CEN-59 · contraste %s sobre %s ≥ %d", (frente, fundo, minimo) => {
  for (const tema of ["claro", "escuro"] as const)
    expect(contraste(cor(frente, tema), cor(fundo, tema))).toBeGreaterThanOrEqual(minimo);
});

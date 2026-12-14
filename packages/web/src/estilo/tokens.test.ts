import { globSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { contraste } from "./contraste.ts";

type Corpo = "claro" | "amarelado" | "chumbo";
const CORPOS: readonly Corpo[] = ["claro", "amarelado", "chumbo"];

const css = readFileSync("src/estilo/tokens.css", "utf8");
const BLOCO_AMARELADO = /\[data-bege="amarelado"\]\s*\{[^}]*\}/;
const amarelado = BLOCO_AMARELADO.exec(css)?.[0] ?? "";
const comum = css.replace(BLOCO_AMARELADO, "");

function declarado(token: string, bloco: string): string | undefined {
  return new RegExp(`(?<![\\w-])${token}:\\s*([^;]+);`).exec(bloco)?.[1]?.trim();
}

/** Segue light-dark() e var() até chegar ao #rrggbb que vale naquele corpo. */
function cor(token: string, corpo: Corpo): string {
  let valor =
    (corpo === "amarelado" ? declarado(token, amarelado) : undefined) ?? declarado(token, comum);
  if (!valor) throw new Error(`Token ausente em tokens.css: ${token}`);
  const dupla = /^light-dark\(\s*([^,]+?)\s*,\s*([^,]+?)\s*\)$/.exec(valor);
  if (dupla) valor = dupla[corpo === "chumbo" ? 2 : 1] ?? "";
  const outro = /^var\((--[\w-]+)\)$/.exec(valor)?.[1];
  if (outro) return cor(outro, corpo);
  if (!/^#[0-9a-fA-F]{6}$/.test(valor)) {
    throw new Error(`Valor não é cor #rrggbb em ${token}: ${valor}`);
  }
  return valor;
}

const PARES = [
  ["--tinta", "--corpo", 4.5],
  ["--tinta", "--fundo", 4.5],
  ["--tinta", "--rebaixo", 4.5],
  ["--tinta-suave", "--corpo", 4.5],
  ["--tinta-suave", "--fundo", 4.5],
  ["--tinta-suave", "--rebaixo", 4.5],
  ["--erro", "--corpo", 4.5],
  ["--rebaixo-borda", "--corpo", 3],
  ["--rebaixo-borda", "--rebaixo", 3],
  ["--foco", "--corpo", 3],
  ["--foco", "--fundo", 3],
  ["--foco", "--rebaixo", 3],
  ["--tecla-laranja-tinta", "--tecla-laranja", 4.5],
  ["--tecla-preta-tinta", "--tecla-preta", 4.5],
  ["--tecla-cinza-escura-tinta", "--tecla-cinza-escura", 4.5],
  ["--tecla-cinza-clara-tinta", "--tecla-cinza-clara", 4.5],
  ["--tecla-branca-tinta", "--tecla-branca", 4.5],
  ["--display-tinta", "--display", 4.5],
  ["--display-tinta-suave", "--display", 4.5],
  ["--segmento", "--display", 4.5],
  ["--display-tinta", "--display-destaque", 4.5],
  ["--display-tinta-suave", "--display-destaque", 4.5],
  ["--segmento", "--display-destaque", 4.5],
  ["--dourado", "--display", 4.5],
  ["--display", "--segmento", 4.5],
  ["--sinal-verde", "--display", 3],
  ["--sinal-ambar", "--display", 3],
  ["--sinal-vermelho", "--display", 3],
  ["--sinal-azul", "--display", 3],
  ["--sinal-contorno", "--display", 3],
  ["--sinal-verde", "--display-destaque", 3],
  ["--sinal-ambar", "--display-destaque", 3],
  ["--sinal-vermelho", "--display-destaque", 3],
  ["--sinal-contorno", "--display-destaque", 3],
  ["--qr-tinta", "--qr-fundo", 7],
  ["--botao-tinta-escura", "--amarelo", 3],
  ["--botao-tinta-escura", "--verde", 3],
  ["--botao-tinta-escura", "--dourado", 3],
  ["--botao-tinta-clara", "--vermelho", 3],
  ["--botao-tinta-clara", "--neutro", 3],
  ["--botao-tinta-clara", "--neutro-escuro", 3],
  ["--botao-tinta-clara", "--vermelho-brilho", 3],
  ["--botao-tinta-clara", "--neutro-brilho", 3],
  ["--botao-tinta-clara", "--neutro-escuro-brilho", 3],
  ["--botao-tinta-escura", "--amarelo-sombra", 3],
  ["--botao-tinta-escura", "--verde-sombra", 3],
  ["--botao-tinta-escura", "--dourado-sombra", 3],
  ["--botao-tinta-clara", "--vermelho-sombra", 3],
  ["--botao-tinta-clara", "--neutro-sombra", 3],
  ["--botao-tinta-clara", "--neutro-escuro-sombra", 3],
  ["--botao-tinta-escura", "--amarelo-brilho", 3],
  ["--botao-tinta-escura", "--verde-brilho", 3],
  ["--botao-tinta-escura", "--dourado-brilho", 3],
] as const;

test.each(PARES)("CEN-59 · contraste %s sobre %s ≥ %d", (frente, fundo, minimo) => {
  for (const corpo of CORPOS)
    expect(contraste(cor(frente, corpo), cor(fundo, corpo)), corpo).toBeGreaterThanOrEqual(minimo);
});

test("o bege amarelado muda o bege e não o chumbo", () => {
  for (const token of ["--fundo", "--corpo", "--rebaixo"]) {
    expect(cor(token, "amarelado"), token).not.toBe(cor(token, "claro"));
  }
  expect(amarelado).not.toContain("--chumbo-");
});

const semComentario = (texto: string) => texto.replace(/\/\*[\s\S]*?\*\//g, "");
const BLOCO_THEME = /@theme[^{]*\{[^}]*\}/;
const usados = (texto: string) =>
  [...texto.matchAll(/var\(\s*(--[\w-]+)/g)].map(([, nome]) => nome);

test("todo token é usado, e o @theme só aponta para token que existe", () => {
  const limpo = semComentario(css);
  const declarados = new Set(
    [...limpo.replace(BLOCO_THEME, "").matchAll(/(--[\w-]+)\s*:/g)].map(([, nome]) => nome),
  );
  expect(declarados.size).toBeGreaterThan(50);
  const codigo = globSync("{src,vitrine}/**/*.{css,ts,tsx}")
    .filter((arquivo) => !arquivo.includes(".test."))
    .map((arquivo) => semComentario(readFileSync(arquivo, "utf8")));
  const emUso = new Set(codigo.flatMap(usados));
  expect([...declarados].filter((token) => !emUso.has(token))).toEqual([]);

  const doTheme = usados(BLOCO_THEME.exec(limpo)?.[0] ?? "");
  expect(doTheme.length).toBeGreaterThan(0);
  expect(doTheme.filter((token) => !declarados.has(token))).toEqual([]);
});

test("nenhuma cor fora dos tokens", () => {
  const arquivos = globSync("src/componentes/**/*.css");
  expect(arquivos.length).toBeGreaterThan(10);
  const COR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\([^)]*\)/gi;
  // Sombra e realce: preto ou branco, com ou sem transparência.
  const PRETO_OU_BRANCO = /^rgb\((0 0 0|255 255 255)( \/ [\d.]+)?\)$/;
  const fora = arquivos.flatMap((arquivo) =>
    (semComentario(readFileSync(arquivo, "utf8")).match(COR) ?? [])
      .filter((cor) => !PRETO_OU_BRANCO.test(cor))
      .map((cor) => `${arquivo}: ${cor}`),
  );
  expect(fora).toEqual([]);
});

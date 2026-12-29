import { globSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { contraste, luminancia, matizOklch } from "./contraste.ts";
import { type Corpo, cor } from "./corDoToken.ts";

const CORPOS: readonly Corpo[] = ["bege", "chumbo"];

const css = readFileSync("src/estilo/tokens.css", "utf8");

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
  ["--botao-tinta-clara", "--vermelho", 3],
  ["--botao-tinta-clara", "--neutro", 3],
  ["--botao-tinta-clara", "--neutro-escuro", 3],
  ["--botao-tinta-clara", "--vermelho-brilho", 3],
  ["--botao-tinta-clara", "--neutro-brilho", 3],
  ["--botao-tinta-clara", "--neutro-escuro-brilho", 3],
  ["--botao-tinta-escura", "--amarelo-sombra", 3],
  ["--botao-tinta-escura", "--verde-sombra", 3],
  ["--botao-tinta-clara", "--vermelho-sombra", 3],
  ["--botao-tinta-clara", "--neutro-sombra", 3],
  ["--botao-tinta-clara", "--neutro-escuro-sombra", 3],
  ["--botao-tinta-escura", "--amarelo-brilho", 3],
  ["--botao-tinta-escura", "--verde-brilho", 3],
] as const;

test.each(PARES)("CEN-59 · contraste %s sobre %s ≥ %d", (frente, fundo, minimo) => {
  for (const corpo of CORPOS)
    expect(contraste(cor(frente, corpo), cor(fundo, corpo)), corpo).toBeGreaterThanOrEqual(minimo);
});

const AZUL_VITORIA = ["--azul-vitoria", "--azul-vitoria-brilho", "--azul-vitoria-sombra"];

test("azul da vitória tem par de contraste com o texto do botão nos dois corpos", () => {
  for (const corpo of CORPOS)
    for (const token of AZUL_VITORIA)
      expect(
        contraste(cor("--botao-tinta-escura", corpo), cor(token, corpo)),
        `${token} no ${corpo}`,
      ).toBeGreaterThanOrEqual(4.5);
});

test("azul da vitória não é o azul do empate", () => {
  for (const corpo of CORPOS)
    for (const token of AZUL_VITORIA) {
      const distancia = Math.abs(
        matizOklch(cor(token, corpo)) - matizOklch(cor("--sinal-azul", corpo)),
      );
      expect(Math.min(distancia, 360 - distancia), `${token} no ${corpo}`).toBeGreaterThanOrEqual(
        25,
      );
    }
});

test("tecla travada tem texto com 3:1 ou mais nos dois corpos", () => {
  expect(css).toMatch(/--tecla-travada-tinta:\s*var\(--tinta-suave\);/);
  for (const corpo of CORPOS)
    expect(
      contraste(cor("--tecla-travada-tinta", corpo), cor("--tecla-travada-fundo", corpo)),
      corpo,
    ).toBeGreaterThanOrEqual(3);
});

test("cinza-clara no chumbo tem par de contraste e é mais escura que a de hoje", () => {
  const fundo = cor("--tecla-cinza-clara-fundo-chumbo", "chumbo");
  const tinta = cor("--tecla-cinza-clara-tinta-chumbo", "chumbo");
  expect(contraste(tinta, fundo)).toBeGreaterThanOrEqual(4.5);
  expect(luminancia(fundo)).toBeLessThan(luminancia(cor("--tecla-cinza-clara", "chumbo")));
  expect(luminancia(tinta)).toBeLessThanOrEqual(
    luminancia(cor("--tecla-cinza-clara-tinta", "chumbo")),
  );
});

/** O valor de cada variável declarada no `@theme inline`. */
function doThemeInline(): Map<string, string> {
  const bloco = /@theme inline\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  return new Map(
    [...bloco.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, nome, valor]) => [
      nome ?? "",
      (valor ?? "").trim(),
    ]),
  );
}

test("o mapa do shadcn aponta para tokens de função", () => {
  const tema = doThemeInline();
  const esperado: Record<string, string> = {
    "--color-background": "var(--fundo)",
    "--color-foreground": "var(--tinta)",
    "--color-primary": "var(--tecla-laranja)",
    "--color-primary-foreground": "var(--tecla-laranja-tinta)",
    "--color-border": "var(--linha)",
    "--color-input": "var(--rebaixo-borda)",
    "--color-ring": "var(--foco)",
    "--color-popover": "var(--corpo)",
    "--color-popover-foreground": "var(--tinta)",
    "--color-muted": "var(--rebaixo)",
    "--color-muted-foreground": "var(--tinta-suave)",
    "--color-accent": "var(--rebaixo)",
    "--color-accent-foreground": "var(--tinta)",
    "--color-destructive": "var(--erro)",
    "--color-sidebar": "var(--corpo)",
    "--color-sidebar-foreground": "var(--tinta)",
    "--color-sidebar-primary": "var(--tecla-laranja)",
    "--color-sidebar-primary-foreground": "var(--tecla-laranja-tinta)",
    "--color-sidebar-accent": "var(--rebaixo)",
    "--color-sidebar-accent-foreground": "var(--tinta)",
    "--color-sidebar-border": "var(--linha)",
    "--color-sidebar-ring": "var(--foco)",
    "--font-sans": "var(--fonte-rotulo)",
  };
  for (const [nome, valor] of Object.entries(esperado)) expect(tema.get(nome), nome).toBe(valor);
  // Nenhuma cor do mapa é escrita à mão: todas resolvem para um token nos dois corpos.
  for (const [nome, valor] of tema) {
    if (!nome.startsWith("--color-")) continue;
    const token = /^var\((--[\w-]+)\)$/.exec(valor)?.[1];
    expect(token, nome).toBeDefined();
    for (const corpo of CORPOS) expect(cor(token ?? "", corpo), nome).toMatch(/^#[0-9a-f]{6}$/i);
  }
  // O raio do bloco (DESIGN.md: bloco em 14 px), na raiz: o @theme inline só aponta para ele.
  expect(semComentario(css).replace(BLOCO_THEME, "")).toMatch(/--radius:\s*0\.875rem;/);
});

test("--radius-sm, md, lg e xl derivam do --radius", () => {
  const tema = doThemeInline();
  expect(tema.get("--radius-sm")).toBe("calc(var(--radius) - 4px)");
  expect(tema.get("--radius-md")).toBe("calc(var(--radius) - 2px)");
  expect(tema.get("--radius-lg")).toBe("var(--radius)");
  expect(tema.get("--radius-xl")).toBe("calc(var(--radius) + 4px)");
});

const semComentario = (texto: string) => texto.replace(/\/\*[\s\S]*?\*\//g, "");
const BLOCO_THEME = /@theme[^{]*\{[^}]*\}/;
const usados = (texto: string) =>
  [...texto.matchAll(/var\(\s*(--[\w-]+)/g)].map(([, nome]) => nome);
/** Pelo nome, entre aspas: o confete lê as cores do CSS na hora (`getPropertyValue`). */
const lidosPeloNome = (texto: string) =>
  [...texto.matchAll(/["'](--[\w-]+)["']/g)].map(([, nome]) => nome);

test("todo token é usado, e o @theme só aponta para token que existe", () => {
  const limpo = semComentario(css);
  const declarados = new Set(
    [...limpo.replace(BLOCO_THEME, "").matchAll(/(--[\w-]+)\s*:/g)].map(([, nome]) => nome),
  );
  expect(declarados.size).toBeGreaterThan(50);
  const codigo = globSync("{src,vitrine}/**/*.{css,ts,tsx}")
    .filter((arquivo) => !arquivo.includes(".test."))
    .map((arquivo) => semComentario(readFileSync(arquivo, "utf8")));
  const emUso = new Set([...codigo.flatMap(usados), ...codigo.flatMap(lidosPeloNome)]);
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

import { globSync, readFileSync } from "node:fs";
import { renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useIsMobile } from "./use-mobile.ts";

/**
 * Os componentes de base do shadcn/ui (spec R1, Task 4) saem do gerador e são ajustados à mão:
 * estas regras pegam o que o gerador põe e o projeto não quer (tema escuro por `dark:`, animação
 * pelas classes do `tw-animate-css`, cookie e atalho da sidebar, textos em inglês).
 */
const PASTA = "src/componentes/ui";
const ARQUIVOS = globSync(`${PASTA}/*.{ts,tsx}`)
  .map((caminho) => caminho.replaceAll("\\", "/"))
  .filter((caminho) => !caminho.endsWith(".test.ts"));
const ler = (caminho: string) => readFileSync(caminho, "utf8");
const FONTES = ARQUIVOS.map((caminho) => [caminho, ler(caminho)] as const);

/** Os arquivos (e as linhas) em que a expressão aparece. */
function ondeAparece(expressao: RegExp): string[] {
  return FONTES.flatMap(([caminho, texto]) =>
    texto
      .split("\n")
      .map((linha, i) => [linha, i + 1] as const)
      .filter(([linha]) => expressao.test(linha))
      .map(([linha, numero]) => `${caminho}:${numero} ${linha.trim()}`),
  );
}

test("os componentes de base existem", () => {
  const nomes = ARQUIVOS.map((caminho) => caminho.slice(PASTA.length + 1)).sort();
  expect(nomes).toEqual(
    [
      "cn.ts",
      "dropdown-menu.tsx",
      "input.tsx",
      "separator.tsx",
      "sheet.tsx",
      "sidebar.tsx",
      "skeleton.tsx",
      "switch.tsx",
      "tooltip.tsx",
      "use-mobile.ts",
    ].sort(),
  );
});

test("nenhum dark: nos componentes de base", () => {
  expect(ondeAparece(/\bdark:/)).toEqual([]);
});

test("nenhuma classe animate-, fade-, slide- ou zoom-", () => {
  expect(ondeAparece(/\b(?:animate|fade|slide|zoom)-(?:in|out|\w)/)).toEqual([]);
});

test("nenhum document.cookie nem atalho de teclado na sidebar", () => {
  const sidebar = ler(`${PASTA}/sidebar.tsx`);
  expect(sidebar).not.toContain("document.cookie");
  expect(sidebar).not.toContain("SIDEBAR_COOKIE");
  expect(sidebar).not.toContain("SIDEBAR_KEYBOARD_SHORTCUT");
  expect(sidebar).not.toMatch(/metaKey|ctrlKey|keydown/);
});

test("nenhum import de @radix-ui/* (só radix-ui) nem de ./button", () => {
  expect(ondeAparece(/from\s+["']@radix-ui\//)).toEqual([]);
  expect(ondeAparece(/from\s+["'](?:\.\/|@\/componentes\/ui\/)button["']/)).toEqual([]);
});

test("SidebarInset não é main", () => {
  const sidebar = ler(`${PASTA}/sidebar.tsx`);
  const inicio = sidebar.indexOf("function SidebarInset");
  expect(inicio).toBeGreaterThan(-1);
  const corpo = sidebar.slice(inicio, sidebar.indexOf("\n}\n", inicio));
  // a marcação JSX começa a linha; os comentários podem citar o `<main>`
  expect(corpo).not.toMatch(/^\s*<main\b/m);
  expect(corpo).toMatch(/^\s*<div\b/m);
  expect(ondeAparece(/^\s*<main\b/)).toEqual([]);
});

test('nenhum import de "cn" (o pacote): só @/componentes/ui/cn', () => {
  expect(ondeAparece(/from\s+["']cn["']/)).toEqual([]);
  // quem usa o cn() o importa do nosso cn.ts
  for (const [caminho, texto] of FONTES) {
    if (caminho.endsWith("/cn.ts") || !/\bcn\(/.test(texto)) continue;
    expect(texto, caminho).toContain('from "@/componentes/ui/cn"');
  }
});

test("nenhum texto em inglês à vista ou para o leitor", () => {
  const INGLES = [
    '"Close"',
    ">Close<",
    "Toggle Sidebar",
    ">Sidebar<",
    "Displays the mobile sidebar.",
  ];
  for (const ingles of INGLES)
    expect(
      FONTES.filter(([, texto]) => texto.includes(ingles)).map(([caminho]) => caminho),
      ingles,
    ).toEqual([]);
});

test("o base.css exclui componentes/ui e o PainelJogador", () => {
  const base = ler("src/estilo/base.css");
  expect(base).toContain('@source not "../componentes/ui";');
  expect(base).toContain('@source not "../jogador/PainelJogador.tsx";');
});

test("o utilitarios.css do telão não lista componentes/ui", () => {
  const telao = ler("src/telao/utilitarios.css");
  expect(telao).toContain('@source ".";');
  expect(telao).not.toMatch(/@source[^;]*componentes\/ui/);
  // e a mesa e a vitrine listam
  expect(ler("src/organizador/utilitarios.css")).toContain('@source "../componentes/ui";');
  expect(ler("vitrine/utilitarios.css")).toContain('@source "../src/componentes/ui";');
});

test("sheet.css anima por @keyframes nos dois lados e desliga com prefers-reduced-motion", () => {
  const css = ler(`${PASTA}/sheet.css`);
  expect(css).toContain("@keyframes");
  for (const lado of ["right", "left"]) {
    const regras = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(
      ([, seletor]) => seletor?.includes(lado) && !seletor.includes("@keyframes"),
    );
    expect(
      regras.some(([, , corpo]) => /\banimation(?:-name)?\s*:/.test(corpo ?? "")),
      lado,
    ).toBe(true);
  }
  expect(css).not.toMatch(/transition[^;]*transform/);
  expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[^}]*animation:\s*none/);
  expect(css).toContain("--curva-saida");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** `matchMedia` de mentira que só responde à consulta de largura máxima, na largura dada. */
function larguraDaJanela(largura: number) {
  vi.stubGlobal("innerWidth", largura);
  vi.stubGlobal(
    "matchMedia",
    vi.fn((consulta: string) => {
      const maximo = /\(max-width:\s*([\d.]+)rem\)/.exec(consulta)?.[1];
      return {
        matches: maximo !== undefined && largura <= Number(maximo) * 16,
        media: consulta,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      };
    }),
  );
}

test("useIsMobile segue (max-width: 64rem)", () => {
  larguraDaJanela(1023);
  expect(renderHook(() => useIsMobile()).result.current).toBe(true);
  expect(window.matchMedia).toHaveBeenCalledWith("(max-width: 64rem)");
  larguraDaJanela(1025);
  expect(renderHook(() => useIsMobile()).result.current).toBe(false);
});

import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  conferirCssInicial,
  medirPacoteInicial,
  TETO_PACOTE_INICIAL_BYTES,
} from "./teto-pacote.ts";

/** Cada arquivo falso repete o próprio nome: o tamanho comprimido muda de um para outro. */
const conteudo = (caminho: string) => Buffer.from(caminho.repeat(50));
const gzip = (caminho: string) => gzipSync(conteudo(caminho), { level: 9 }).byteLength;

describe("teto do pacote inicial", () => {
  it("soma o gzip do script, dos modulepreload e do css do index.html", () => {
    const html = `<!doctype html><head>
      <script type="module" crossorigin src="/assets/index-a.js"></script>
      <link rel="modulepreload" crossorigin href="/assets/runtime-b.js">
      <link rel="stylesheet" crossorigin href="/assets/index-c.css">
    </head>`;
    const arquivos = ["/assets/index-a.js", "/assets/runtime-b.js", "/assets/index-c.css"];
    expect(medirPacoteInicial(html, conteudo)).toEqual({
      arquivos,
      bytes: arquivos.reduce((soma, caminho) => soma + gzip(caminho), 0),
    });
  });

  it("ignora o que não é inicial", () => {
    const html = `<!doctype html><head>
      <link rel="icon" href="/favicon.ico" sizes="48x48" />
      <link rel="apple-touch-icon" href="/apple-touch-icon-180x180.png" />
      <link rel="manifest" href="/manifest.webmanifest">
      <script src="/classico.js"></script>
      <script type="module" crossorigin src="/assets/index-a.js"></script>
    </head>`;
    expect(medirPacoteInicial(html, conteudo)).toEqual({
      arquivos: ["/assets/index-a.js"],
      bytes: gzip("/assets/index-a.js"),
    });
  });

  it("o teto é 180000", () => {
    expect(TETO_PACOTE_INICIAL_BYTES).toBe(180_000);
  });
});

/** Um `index-*.css` do celular de hoje, em miniatura: tema no `:root` e classes do jogador. */
const CSS_DO_CELULAR =
  ":root,:host{--spacing:.25rem;--radius-lg:var(--radius);--text-sm:.875rem}" +
  ".flex{display:flex}.p-4{padding:calc(var(--spacing)*4)}.jogador{display:grid}";

describe("conferirCssInicial", () => {
  it("CSS sem --spacing no :root é problema", () => {
    const semSpacing = CSS_DO_CELULAR.replace("--spacing:.25rem;", "");
    expect(conferirCssInicial(semSpacing)).toHaveLength(1);
    // no :root, não numa classe qualquer
    expect(conferirCssInicial(`${semSpacing}.x{--spacing:1px}`)).toHaveLength(1);
  });

  it("CSS com --sidebar-width ou bg-sidebar é problema", () => {
    expect(conferirCssInicial(`${CSS_DO_CELULAR}.a{--sidebar-width:16rem}`)).toHaveLength(1);
    expect(conferirCssInicial(`${CSS_DO_CELULAR}.bg-sidebar{background:red}`)).toHaveLength(1);
    expect(
      conferirCssInicial(`${CSS_DO_CELULAR}.w-\\(--sidebar-width\\){width:var(--sidebar-width)}`),
    ).toHaveLength(1);
  });

  it("CSS com .painel-jogador ou w-[80%] é problema", () => {
    expect(conferirCssInicial(`${CSS_DO_CELULAR}.painel-jogador{display:flex}`)).toHaveLength(1);
    expect(conferirCssInicial(`${CSS_DO_CELULAR}.w-\\[80\\%\\]{width:80%}`)).toHaveLength(1);
  });

  it("CSS do celular de hoje não tem problema", () => {
    expect(conferirCssInicial(CSS_DO_CELULAR)).toEqual([]);
  });
});

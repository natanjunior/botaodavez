import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { medirPacoteInicial, TETO_PACOTE_INICIAL_BYTES } from "./teto-pacote.ts";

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

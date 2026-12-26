/**
 * Teto do pacote inicial do celular (spec E6 §6.10): o JS e o CSS que o `index.html` manda
 * carregar de cara, comprimidos. Roda no fim do `build`; o que é preguiçoso (mesa, telão) não conta.
 */
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

export const TETO_PACOTE_INICIAL_BYTES = 180_000;

const atributo = (tag: string, nome: string): string | undefined =>
  new RegExp(`\\s${nome}="([^"]*)"`).exec(tag)?.[1];

/** O arquivo que a tag carrega no início, ou `undefined` se ela não entra na conta. */
function inicial(tag: string): string | undefined {
  if (tag.startsWith("<script"))
    return atributo(tag, "type") === "module" ? atributo(tag, "src") : undefined;
  const rel = atributo(tag, "rel");
  return rel === "modulepreload" || rel === "stylesheet" ? atributo(tag, "href") : undefined;
}

export function medirPacoteInicial(
  html: string,
  ler: (caminho: string) => Uint8Array,
): { arquivos: string[]; bytes: number } {
  const arquivos: string[] = [];
  for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/g)) {
    const caminho = inicial(tag);
    if (caminho !== undefined) arquivos.push(caminho);
  }
  const bytes = arquivos.reduce(
    (soma, caminho) => soma + gzipSync(ler(caminho), { level: 9 }).byteLength,
    0,
  );
  return { arquivos, bytes };
}

if (import.meta.main) {
  const dist = new URL("../dist/", import.meta.url);
  const ler = (caminho: string) => readFileSync(new URL(`.${caminho}`, dist));
  const { arquivos, bytes } = medirPacoteInicial(
    readFileSync(new URL("index.html", dist), "utf8"),
    ler,
  );
  for (const arquivo of arquivos) console.log(arquivo);
  console.log(`pacote inicial: ${bytes} bytes (gzip), teto ${TETO_PACOTE_INICIAL_BYTES}`);
  // `index.html` sem nada para medir é medição quebrada, não pacote pequeno
  if (arquivos.length === 0 || bytes > TETO_PACOTE_INICIAL_BYTES) process.exit(1);
}

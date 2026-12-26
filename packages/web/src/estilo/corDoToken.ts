import { readFileSync } from "node:fs";

/**
 * Só para testes: lê o `tokens.css` (o Vitest roda em `packages/web`) e resolve o valor de um token.
 * Usado pelo contraste (`tokens.test.ts`) e pela The Token Rule (`regraDosTokens.test.ts`).
 */
export type Corpo = "bege" | "chumbo";

const css = readFileSync("src/estilo/tokens.css", "utf8");

/** O valor declarado de um token num trecho de CSS, ou `undefined`. */
function declarado(token: string, bloco: string): string | undefined {
  return new RegExp(`(?<![\\w-])${token}:\\s*([^;]+);`).exec(bloco)?.[1]?.trim();
}

/** Segue light-dark() e var() até chegar ao #rrggbb que vale naquele corpo. */
export function cor(token: string, corpo: Corpo): string {
  let valor = declarado(token, css);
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

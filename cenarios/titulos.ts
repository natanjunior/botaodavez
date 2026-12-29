// A gramática dos títulos (spec E6 §6.1): funções puras, sem ler nada do disco.
import { CENARIOS } from "./cenarios.ts";

export type Camada = "U" | "E";

/**
 * Specs de `e2e/` que abrem a vitrine (peças da E1), e não o app: não contam como E. O
 * `titulos.test.ts` confere que a lista é exatamente a dos specs que importam `e2e/apoio.ts` ou
 * falam com a porta 4174.
 */
export const ARQUIVOS_DA_VITRINE: readonly string[] = [
  "alto-contraste.spec.ts",
  "botao.spec.ts",
  "encaixes.spec.ts",
  "entradas.spec.ts",
  "leitura.spec.ts",
  "montagem.spec.ts",
  "pecas.spec.ts",
  "vitrine.spec.ts",
];

const PRIMEIRO = /^CEN-(\d+)/;
// depois do primeiro: separador e outro `CEN-NN`, ou um `NN` solto que não abra uma frase
const SEGUINTE = /^(?:\s*[,·]\s*|\s+e\s+)(?:CEN-(\d+)|(\d{2})(?=$|\s*[,·]|\s+e\s))/;

/** O maior id da lista: os títulos valem de 01 até ele (a lista cresce; o CEN-69 veio na R1). */
export const MAIOR_CEN = Math.max(...CENARIOS.map((c) => Number(c.id.slice("CEN-".length))));

function idDoNumero(numero: string, segmento: string): string {
  const n = Number(numero);
  if (numero.length !== 2 || n < 1 || n > MAIOR_CEN) {
    throw new Error(`CEN fora de 01..${MAIOR_CEN} no título: "${segmento}"`);
  }
  return `CEN-${numero}`;
}

/** Os CEN do prefixo de um segmento (`describe` ou `test`), na ordem. */
export function cenariosDoTitulo(segmento: string): string[] {
  const ids: string[] = [];
  let resto = segmento;
  let achado = PRIMEIRO.exec(resto);
  while (achado) {
    ids.push(idDoNumero(achado[1] ?? achado[2] ?? "", segmento));
    resto = resto.slice(achado[0].length);
    achado = SEGUINTE.exec(resto);
  }
  return ids;
}

/** A união dos CEN de todos os segmentos: o que está no `describe` vale para os testes de dentro. */
export function cenariosDoTeste(segmentos: readonly string[]): string[] {
  return [...new Set(segmentos.flatMap(cenariosDoTitulo))];
}

export function segmentosDoVitest(nome: string): string[] {
  return nome.split(" > ");
}

/** `file` é o do JSON do `playwright test --list`, relativo ao `testDir`. */
export function camadaDoArquivo(config: "e2e" | "completo", file: string): "E" | null {
  if (config === "e2e" && ARQUIVOS_DA_VITRINE.includes(file)) return null;
  return "E";
}

export function conferir(testes: readonly { segmentos: string[]; camada: Camada }[]): {
  faltam: { id: string; camada: Camada }[];
} {
  const cobertos = new Set<string>();
  for (const { segmentos, camada } of testes) {
    for (const id of cenariosDoTeste(segmentos)) cobertos.add(`${id} ${camada}`);
  }
  const faltam = CENARIOS.flatMap(({ id, tipo }) =>
    (["U", "E"] as const)
      .filter((camada) => tipo.includes(camada) && !cobertos.has(`${id} ${camada}`))
      .map((camada) => ({ id, camada })),
  );
  return { faltam };
}

// Confere que cada um dos 66 cenários tem teste na camada do tipo dele (spec E6 §6.1).
// Lê só os títulos (`vitest list` e `playwright test --list`): nenhum teste roda.
// Os testes do `packages/web` não são listados: componentes em jsdom não contam como U.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CENARIOS } from "./cenarios.ts";
import { camadaDoArquivo, conferir, segmentosDoVitest } from "./titulos.ts";

type Teste = Parameters<typeof conferir>[0][number];

type SuiteDoPlaywright = {
  title: string;
  suites?: SuiteDoPlaywright[];
  specs?: { title: string; file: string }[];
};

const RAIZ = fileURLToPath(new URL("..", import.meta.url));

// o comando vai inteiro numa string: com `shell`, passar `args` à parte é desaconselhado pelo Node
function rodar(comando: string, pasta: string): string {
  return execFileSync(comando, {
    cwd: join(RAIZ, pasta),
    shell: true,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "inherit"],
  });
}

function doVitest(pasta: string, opcoes = ""): Teste[] {
  const temporaria = mkdtempSync(join(tmpdir(), "bdv-cenarios-"));
  const saida = join(temporaria, "lista.json");
  try {
    rodar(`pnpm exec vitest list ${opcoes} "--json=${saida}"`, pasta);
    const lista = JSON.parse(readFileSync(saida, "utf8")) as { name: string }[];
    return lista.map(({ name }) => ({ segmentos: segmentosDoVitest(name), camada: "U" }));
  } finally {
    rmSync(temporaria, { recursive: true, force: true });
  }
}

function doPlaywright(config: "e2e" | "completo", arquivo: string): Teste[] {
  const json = rodar(`pnpm exec playwright test --list --reporter=json -c ${arquivo}`, ".");
  const testes: Teste[] = [];
  const descer = (suite: SuiteDoPlaywright, acima: readonly string[]): void => {
    for (const { title, file } of suite.specs ?? []) {
      const camada = camadaDoArquivo(config, file);
      if (camada) testes.push({ segmentos: [...acima, title], camada });
    }
    for (const dentro of suite.suites ?? []) descer(dentro, [...acima, dentro.title]);
  };
  // o primeiro nível é o arquivo: o título dele não entra nos segmentos
  for (const doArquivo of (JSON.parse(json) as { suites: SuiteDoPlaywright[] }).suites) {
    descer(doArquivo, []);
  }
  return testes;
}

const COMPLETO = "playwright.completo.config.ts";

const { faltam } = conferir([
  ...doVitest("packages/domain"),
  ...doVitest("packages/server"),
  ...doVitest("packages/server", "--config vitest.integracao.config.ts"),
  ...doPlaywright("e2e", "playwright.config.ts"),
  ...(existsSync(join(RAIZ, COMPLETO)) ? doPlaywright("completo", COMPLETO) : []),
]);

const emFalta = new Set(faltam.map(({ id, camada }) => `${id} ${camada}`));
const situacao = (id: string, tipo: string, camada: "U" | "E") => {
  if (!tipo.includes(camada)) return "-";
  return emFalta.has(`${id} ${camada}`) ? "falta" : "ok";
};

console.log("CEN     tipo  U      E");
for (const { id, tipo } of CENARIOS) {
  console.log(
    `${id}  ${tipo.padEnd(4)}  ${situacao(id, tipo, "U").padEnd(5)}  ${situacao(id, tipo, "E")}`,
  );
}
const incompletos = new Set(faltam.map(({ id }) => id)).size;
console.log(`\n${CENARIOS.length - incompletos} de ${CENARIOS.length} cobertos`);
process.exitCode = faltam.length > 0 ? 1 : 0;

/**
 * O `globalSetup` da fumaça: confere o env do Supabase local (sem ele, falha com a mensagem das
 * `BDV_TESTE_*`) e cria a conta do organizador desta execução no Auth de verdade. O spec entra com
 * ela pela tela, e o `desmontar.ts` a apaga no fim.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { criarContaOrganizador, envSupabase } from "../packages/server/src/teste/supabase.ts";

export type ContaCompleto = { id: string; email: string; senha: string };

/** Em `test-results/` (ignorado pelo git): a senha é efêmera, mas não vai para o repositório. */
export const ARQUIVO_DA_CONTA = fileURLToPath(
  new URL("../test-results/conta-completo.json", import.meta.url),
);

export function lerConta(): ContaCompleto {
  return JSON.parse(readFileSync(ARQUIVO_DA_CONTA, "utf8")) as ContaCompleto;
}

export default async function preparar(): Promise<void> {
  envSupabase();
  const conta = await criarContaOrganizador();
  mkdirSync(dirname(ARQUIVO_DA_CONTA), { recursive: true });
  writeFileSync(ARQUIVO_DA_CONTA, JSON.stringify(conta));
}

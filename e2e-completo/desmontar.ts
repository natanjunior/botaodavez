/**
 * O `globalTeardown` da fumaça: apaga os jogos da conta (a FK de `jogos.organizador_id` não tem
 * `on delete`) e depois a conta no Auth, e por fim o arquivo com a senha.
 */
import { existsSync, rmSync } from "node:fs";
import { conectarBanco } from "../packages/server/src/persistencia/postgres.ts";
import { apagarConta, apagarJogosDe, envSupabase } from "../packages/server/src/teste/supabase.ts";
import { ARQUIVO_DA_CONTA, lerConta } from "./preparar.ts";

export default async function desmontar(): Promise<void> {
  // o `preparar` falhou antes de criar a conta: nada para apagar
  if (!existsSync(ARQUIVO_DA_CONTA)) return;
  const { id } = lerConta();
  const sql = conectarBanco({ urlBanco: envSupabase().urlBanco, prepararConsultas: false });
  try {
    await apagarJogosDe(sql, id);
  } finally {
    await sql.end();
  }
  await apagarConta(id);
  rmSync(ARQUIVO_DA_CONTA, { force: true });
}

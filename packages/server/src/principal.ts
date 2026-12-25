import { aleatorioSeguro } from "./aleatorio.ts";
import { criarServidor, fecharEmOrdem } from "./app.ts";
import { criarVerificadorJwt } from "./auth.ts";
import type { Dependencias } from "./cerebro/tipos.ts";
import { instalarWebSocket } from "./conexao.ts";
import { type Config, lerConfig } from "./config.ts";
import { criarLimites } from "./limite.ts";
import { criarLog } from "./log.ts";
import { conectarBanco, criarRepositorioPostgres } from "./persistencia/postgres.ts";
import { criarSalao, OCIOSO_MS } from "./salao.ts";

const log = criarLog();

// Não sai do processo: com 1 réplica, isso derrubaria todos os jogos (spec §4).
const naoTratado = (e: unknown) => log.erro("naoTratado", { mensagem: String(e) });
process.on("unhandledRejection", naoTratado);
process.on("uncaughtException", naoTratado);

let config: Config;
try {
  config = lerConfig(process.env);
} catch (e) {
  log.erro("configInvalida", { mensagem: String(e) });
  process.exit(1);
}

const deps: Dependencias = {
  agora: Date.now,
  sorteio: aleatorioSeguro,
  novoId: () => crypto.randomUUID(),
  agendar(fn, emMs) {
    const t = setTimeout(fn, emMs);
    return () => clearTimeout(t);
  },
  log,
};
const sql = conectarBanco(config);
const salao = criarSalao({ repositorio: criarRepositorioPostgres(sql), deps, ociosoMs: OCIOSO_MS });
const ws = instalarWebSocket({
  salao,
  verificarJwt: criarVerificadorJwt(config.urlSupabase),
  limites: criarLimites(deps.agora),
  config,
  log,
  deps,
});

try {
  const { porta } = await criarServidor({
    config,
    log,
    rotas: ws.rotas,
    wss: ws.wss,
    aoFechar: fecharEmOrdem({ ws, salao, sql }),
  }).iniciar(config.porta);
  log.info("servidorNoAr", { porta });
} catch (e) {
  log.erro("falhaAoIniciar", { mensagem: String(e) });
  process.exit(1);
}

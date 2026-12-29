import { aleatorioSeguro } from "./aleatorio.ts";
import { criarApi } from "./api.ts";
import { criarServidor, fecharEmOrdem } from "./app.ts";
import { criarVerificadorJwt } from "./auth.ts";
import type { Dependencias } from "./cerebro/tipos.ts";
import { instalarWebSocket } from "./conexao.ts";
import { type Config, lerConfig } from "./config.ts";
import { criarLimites } from "./limite.ts";
import { criarLog, descreverErro } from "./log.ts";
import { conectarBanco, criarRepositorioPostgres } from "./persistencia/postgres.ts";
import { relogioMonotonico } from "./relogio.ts";
import { criarSalao, OCIOSO_MS } from "./salao.ts";

const log = criarLog();

// Não sai do processo: com 1 réplica, isso derrubaria todos os jogos (spec §4).
// O próprio handler não pode lançar: um erro aqui voltaria como outra `uncaughtException`.
const naoTratado = (e: unknown) => {
  try {
    log.erro("naoTratado", { mensagem: descreverErro(e) });
  } catch {
    // sem log possível: segue sem derrubar o processo
  }
};
process.on("unhandledRejection", naoTratado);
process.on("uncaughtException", naoTratado);

let config: Config;
try {
  config = lerConfig(process.env);
} catch (e) {
  log.erro("configInvalida", { mensagem: descreverErro(e) });
  process.exit(1);
}

const deps: Dependencias = {
  // monotônico (S-09): prazos, eventos, `iniciadaEm` e o que vai ao banco
  agora: relogioMonotonico(),
  sorteio: aleatorioSeguro,
  novoId: () => crypto.randomUUID(),
  agendar(fn, emMs) {
    const t = setTimeout(fn, emMs);
    return () => clearTimeout(t);
  },
  log,
};
const sql = conectarBanco(config);
const repositorio = criarRepositorioPostgres(sql);
const salao = criarSalao({ repositorio, deps, ociosoMs: OCIOSO_MS });
const verificarJwt = criarVerificadorJwt(config.urlSupabase);
const limites = criarLimites(deps.agora);
const ws = instalarWebSocket({ salao, verificarJwt, limites, config, log, deps });
const api = criarApi({ salao, repositorio, verificarJwt, limites, config, log, deps });

let fechar: () => Promise<void>;
try {
  const servidor = await criarServidor({
    config,
    log,
    rotas: ws.rotas,
    api,
    wss: ws.wss,
    aoFechar: fecharEmOrdem({ ws, salao, sql }),
  }).iniciar(config.porta);
  fechar = servidor.fechar;
  log.info("servidorNoAr", { porta: servidor.porta });
} catch (e) {
  log.erro("falhaAoIniciar", { mensagem: descreverErro(e) });
  process.exit(1);
}

// Fecha uma vez, na ordem do `fecharEmOrdem`; um segundo sinal durante o fechamento sai na hora.
let fechando = false;
const aoSinal = (sinal: NodeJS.Signals) => {
  if (fechando) {
    log.aviso("sinalDuranteFechamento", { sinal });
    process.exit(1);
  }
  fechando = true;
  log.info("fechando", { sinal });
  fechar().then(
    () => process.exit(0),
    (e: unknown) => {
      log.erro("falhaAoFechar", { mensagem: descreverErro(e) });
      process.exit(1);
    },
  );
};
process.on("SIGTERM", aoSinal);
process.on("SIGINT", aoSinal);

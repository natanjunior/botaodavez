import { criarServidor } from "./app.ts";
import { type Config, lerConfig } from "./config.ts";
import { criarLog } from "./log.ts";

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

try {
  const { porta } = await criarServidor({ config, log }).iniciar(config.porta);
  log.info("servidorNoAr", { porta });
} catch (e) {
  log.erro("falhaAoIniciar", { mensagem: String(e) });
  process.exit(1);
}

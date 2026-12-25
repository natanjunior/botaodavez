/**
 * O servidor do e2e: o mesmo WebSocket e a mesma API do `server`, com o repositório em memória e
 * um verificador de JWT que só aceita o `JWT_E2E`. Roda com `node e2e/servidor-e2e.ts`; não lê
 * env nenhum e não cria jogo ao subir (cada teste cria o seu).
 */
import { aleatorioSeguro, novoSegredo } from "../packages/server/src/aleatorio.ts";
import { criarApi } from "../packages/server/src/api.ts";
import { criarServidor } from "../packages/server/src/app.ts";
import type { VerificarJwt } from "../packages/server/src/auth.ts";
import type { Dependencias } from "../packages/server/src/cerebro/tipos.ts";
import { instalarWebSocket } from "../packages/server/src/conexao.ts";
import type { Config } from "../packages/server/src/config.ts";
import { criarLimites } from "../packages/server/src/limite.ts";
import { criarLog } from "../packages/server/src/log.ts";
import { criarRepositorioMemoria } from "../packages/server/src/persistencia/memoria.ts";
import { criarSalao, OCIOSO_MS } from "../packages/server/src/salao.ts";
import { agendarReal, LIMITES_ALTOS } from "../packages/server/src/teste/servidor.ts";
import { JWT_E2E, ORGANIZADOR_E2E, ORIGEM_E2E, PORTA_E2E } from "./jogador/constantes.ts";

const config: Config = {
  porta: PORTA_E2E,
  origens: [ORIGEM_E2E, "http://localhost:5173"],
  urlWeb: ORIGEM_E2E,
  cabecalhoIp: null,
  saltosProxy: 1,
  prepararConsultas: false,
  urlBanco: "",
  urlSupabase: "",
};

const log = criarLog((linha) => process.stdout.write(`${linha}\n`));
const deps: Dependencias = {
  agora: Date.now,
  // o amarelo mais curto (1500 ms): o e2e não espera à toa
  sorteio: () => 0,
  novoId: () => crypto.randomUUID(),
  agendar: agendarReal,
  log,
};

const verificarJwt: VerificarJwt = async (jwt) =>
  jwt === JWT_E2E ? { ok: true, sub: ORGANIZADOR_E2E } : { ok: false, motivo: "invalido" };

const repositorio = criarRepositorioMemoria();
const salao = criarSalao({ repositorio, deps, ociosoMs: OCIOSO_MS });
const limites = criarLimites(deps.agora, LIMITES_ALTOS);
const ws = instalarWebSocket({ salao, verificarJwt, limites, config, log, deps });
// os códigos são aleatórios mesmo com o sorteio fixo (spec §6.12)
const api = criarApi({
  salao,
  repositorio,
  verificarJwt,
  limites,
  config,
  log,
  deps,
  aleatorio: aleatorioSeguro,
  novoSegredo,
});

const servidor = await criarServidor({
  config,
  log,
  rotas: ws.rotas,
  api,
  wss: ws.wss,
  // o `fecharEmOrdem` do `app.ts` fecha o banco, e aqui não há banco
  aoFechar: async () => {
    await ws.encerrar();
    await salao.aguardarFilas(5000);
    salao.parar();
  },
}).iniciar(config.porta);
log.info("servidorE2eNoAr", { porta: servidor.porta });

let fechando = false;
const aoSinal = () => {
  if (fechando) process.exit(1);
  fechando = true;
  servidor.fechar().then(
    () => process.exit(0),
    () => process.exit(1),
  );
};
process.on("SIGTERM", aoSinal);
process.on("SIGINT", aoSinal);

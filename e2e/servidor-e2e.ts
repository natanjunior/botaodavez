/**
 * O servidor do e2e: o `subirServidorMemoria` (sem banco), com um verificador de JWT que só aceita
 * o `JWT_E2E`. Roda com `node e2e/servidor-e2e.ts`; não lê env nenhum e não cria jogo ao subir
 * (cada teste cria o seu).
 */
import { criarLog } from "../packages/server/src/log.ts";
import { LIMITES_ALTOS } from "../packages/server/src/teste/servidor.ts";
import { subirServidorMemoria } from "../packages/server/src/teste/servidorMemoria.ts";
import { JWT_E2E, ORGANIZADOR_E2E, ORIGEM_E2E, PORTA_E2E } from "./comum/constantes.ts";

const log = criarLog((linha) => process.stdout.write(`${linha}\n`));
const servidor = await subirServidorMemoria({
  porta: PORTA_E2E,
  limites: LIMITES_ALTOS,
  origens: [ORIGEM_E2E, "http://localhost:5173"],
  urlWeb: ORIGEM_E2E,
  jwtValido: JWT_E2E,
  organizadorId: ORGANIZADOR_E2E,
  // o amarelo mais curto (1500 ms): o e2e não espera à toa
  sorteio: () => 0,
  log,
});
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

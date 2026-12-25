import * as v from "valibot";
import { CONFIG_JOGO_PADRAO } from "./config.ts";
import { LIMITE_BRUTO_NOME } from "./nome.ts";

// Os tamanhos só barram abuso; o limite em grafemas é o do domínio (`normalizarNome`).
const id = v.pipe(v.string(), v.maxLength(64));
const nome = v.pipe(v.string(), v.maxLength(LIMITE_BRUTO_NOME));
/**
 * Sem caracteres de controle nem surrogate solto: o Postgres recusa `\u0000` e um avatar assim
 * travaria a gravação do jogo inteiro. A lista de estilos é da web, não do domínio.
 */
const semControle = v.regex(/^[^\p{Cc}\p{Cs}]*$/u, "Caractere de controle no avatar.");
const avatar = v.strictObject({
  estilo: v.pipe(v.string(), v.maxLength(40), semControle),
  semente: v.pipe(v.string(), v.maxLength(100), semControle),
});

const resposta = v.variant("tipo", [
  v.strictObject({
    tipo: v.literal("tempo"),
    ms: v.pipe(
      v.number(),
      v.integer(),
      v.minValue(0),
      v.maxValue(CONFIG_JOGO_PADRAO.limiteVerdeMs),
    ),
  }),
  v.strictObject({ tipo: v.literal("queimou") }),
  v.strictObject({ tipo: v.literal("naoApertou") }),
]);

function semCampos<T extends string>(tipo: T) {
  return v.strictObject({ tipo: v.literal(tipo) });
}

function comAlvo<T extends string>(tipo: T) {
  return v.strictObject({ tipo: v.literal(tipo), participacaoId: id });
}

/**
 * O que o cliente pode mandar. `strictObject` recusa campo a mais: é o que barra `organizador`,
 * `identidade`, `participacaoId` e `sorteio` vindos do cliente. O servidor completa o resto ao
 * virar `Comando`: em `pedirEntrada`, `participacaoId`, `identidade` e `organizador`; em `jogar` e
 * `desempatar`, `rodadaId` e `sorteio`. `conectou`, `desconectou` e `tique` nascem no servidor.
 */
export const esquemaMensagemCliente = v.variant("tipo", [
  // do jogador
  v.strictObject({ tipo: v.literal("pedirEntrada"), nome, avatar }),
  v.strictObject({ tipo: v.literal("responder"), rodadaId: id, resposta }),
  semCampos("sair"),
  v.strictObject({ tipo: v.literal("renomear"), nome, avatar }),
  // da mesa
  comAlvo("aceitar"),
  comAlvo("recusar"),
  comAlvo("tirarDoJogo"),
  comAlvo("fecharSem"),
  v.strictObject({
    tipo: v.literal("escalar"),
    participacaoIds: v.pipe(v.array(id), v.maxLength(50)),
  }),
  semCampos("jogar"),
  semCampos("parar"),
  semCampos("desempatar"),
  semCampos("dividirEmpate"),
  semCampos("encerrar"),
  v.strictObject({ tipo: v.literal("renomearJogo"), nome }),
]);

export type MensagemCliente = v.InferOutput<typeof esquemaMensagemCliente>;

import * as v from "valibot";
import type { Retrato } from "./projecao.ts";
import type { Recusa } from "./tipos.ts";

/**
 * Códigos de fechamento do WebSocket. `naoExiste` é só o código, sem mensagem. `naoAutenticado`
 * é o JWT do organizador inválido ou vencido: o cliente reconecta (com um JWT renovado). `interno`
 * é o 1011 do protocolo (erro inesperado do servidor); o cliente reconecta.
 */
export const FECHAMENTO = {
  naoExiste: 4404,
  apagado: 4410,
  semOla: 4400,
  limite: 4429,
  bancoIndisponivel: 4503,
  naoAutenticado: 4401,
  interno: 1011,
  /** O servidor está reiniciando ("service restart" do WebSocket): o cliente volta sozinho. */
  reiniciando: 1012,
  /** O `ola` não chegou no prazo: o cliente tenta de novo. O malformado continua `semOla`. */
  olaAtrasado: 4408,
} as const;

/** Fechamentos em que tentar de novo não adianta. */
export const NAO_RECONECTA: readonly number[] = [
  FECHAMENTO.naoExiste,
  FECHAMENTO.apagado,
  FECHAMENTO.semOla,
];

export const BATIDA_MS = 2500;
export const SILENCIO_CLIENTE_MS = 6000;
export const PRAZO_OLA_MS = 5000;
export const PRAZO_PING_IMEDIATO_MS = 2000;
export const TAMANHO_MAX_QUADRO = 16384;

/** 128 bits em base64url sem `=`: o token do jogador e o segredo do telão. */
export const TOKEN_VALIDO = /^[A-Za-z0-9_-]{22}$/;

/** Os tipos de retrato que o cliente conhece. Um tipo novo exige uma versão nova do cliente. */
export const TIPOS_RETRATO = [
  "naoExiste",
  "entrar",
  "aguardando",
  "recusado",
  "fora",
  "jogo",
  "fim",
] as const satisfies readonly Retrato["tipo"][];

// Falha a compilação se `Retrato["tipo"]` ganhar um tipo que não está na lista.
type Faltando = Exclude<Retrato["tipo"], (typeof TIPOS_RETRATO)[number]>;
const _todos: [Faltando] extends [never] ? true : never = true;

const segredo = v.pipe(v.string(), v.regex(TOKEN_VALIDO));
const jwt = v.pipe(v.string(), v.maxLength(4096));

/** A primeira mensagem do socket: diz quem está do outro lado. */
export const esquemaOla = v.variant("papel", [
  v.strictObject({
    tipo: v.literal("ola"),
    papel: v.literal("jogador"),
    token: segredo,
    jwt: v.exactOptional(jwt),
  }),
  v.strictObject({ tipo: v.literal("ola"), papel: v.literal("organizador"), jwt }),
  v.strictObject({ tipo: v.literal("ola"), papel: v.literal("telao"), segredo }),
]);

export type Ola = v.InferOutput<typeof esquemaOla>;

// O servidor é a autoridade (05, princípio 5): do retrato e da recusa só se confere o
// discriminante, e o tipo é o do domínio. Um schema completo duplicaria `projecao.ts` e
// `tipos.ts`. O envelope aceita campo a mais, para um cliente em cache não recusar o que um
// servidor mais novo manda.
const retrato = v.pipe(
  v.looseObject({ tipo: v.picklist(TIPOS_RETRATO) }),
  v.transform((r) => r as unknown as Retrato),
);
const recusa = v.pipe(
  v.looseObject({ codigo: v.string() }),
  v.transform((r) => r as unknown as Recusa),
);

/** O que o servidor manda pelo socket. */
export const esquemaEnvelopeServidor = v.variant("tipo", [
  v.looseObject({
    tipo: v.literal("retrato"),
    carga: v.string(),
    versao: v.number(),
    gravacao: v.nullable(v.picklist(["ok", "atrasada", "falhou"])),
    retrato,
  }),
  v.looseObject({ tipo: v.literal("recusa"), recusa }),
  v.looseObject({
    tipo: v.literal("erro"),
    erro: v.picklist([
      "mensagemInvalida",
      "interno",
      "limite",
      "bancoIndisponivel",
      "naoAutenticado",
    ]),
    esperarMs: v.exactOptional(v.number()),
  }),
  v.looseObject({ tipo: v.literal("batida") }),
]);

export type MensagemServidor = v.InferOutput<typeof esquemaEnvelopeServidor>;

/**
 * A versão do app (spec E6): o cliente que recebe um retrato de tipo que não conhece pede ao
 * service worker que procure uma versão nova, no máximo uma vez por minuto (um servidor mais novo
 * manda o tipo novo a cada retrato).
 */

/** Intervalo mínimo entre dois `update()` pedidos por um tipo de retrato desconhecido. */
export const INTERVALO_VERIFICAR_TIPO_MS = 60_000;

let registro: ServiceWorkerRegistration | null = null;
/** O `Date.now()` do último `update()` pedido; `null` antes do primeiro. */
let ultimaVerificacao: number | null = null;

/** Guarda o registro do service worker (o `pwa.ts` o passa quando o registro sai). */
export function definirRegistro(r: ServiceWorkerRegistration | null): void {
  registro = r;
}

/** Pede ao service worker que procure uma versão nova; sem registro, nada (e não gasta a vez). */
export function pedirVerificacao(): void {
  if (registro === null) return;
  const agora = Date.now();
  if (ultimaVerificacao !== null && agora - ultimaVerificacao < INTERVALO_VERIFICAR_TIPO_MS) return;
  ultimaVerificacao = agora;
  // sem rede ou com o SW trocando, o `update()` rejeita: a próxima vez tenta de novo
  registro.update().catch(() => {});
}

/** Só para testes: esquece o registro e a última verificação. */
export function __zerarVersao(): void {
  registro = null;
  ultimaVerificacao = null;
}

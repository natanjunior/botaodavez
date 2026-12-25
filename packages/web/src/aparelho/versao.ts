/**
 * A versão do app (spec E6): o cliente que recebe um retrato de tipo que não conhece pede ao
 * service worker que procure uma versão nova, no máximo uma vez por minuto (um servidor mais novo
 * manda o tipo novo a cada retrato). O `pwa.ts` registra o SW e conta aqui quando há versão nova.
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

/** A função de atualizar que o `registerSW` devolve (`true` recarrega a página depois). */
type Atualizador = (recarregar: boolean) => Promise<void>;

/** Há um service worker novo esperando (o `onNeedRefresh` do registro). */
let disponivel = false;
let atualizador: Atualizador | null = null;

/** O service worker novo terminou de instalar e espera a página pedir a troca. */
export function marcarVersaoNova(): void {
  disponivel = true;
}

/** Guarda a função de atualizar do registro (o `pwa.ts` a passa quando registra). */
export function definirAtualizador(f: Atualizador): void {
  atualizador = f;
}

/** A função de atualizar guardada, ou `null` sem registro (dev, vitrine, navegador sem SW). */
export function atualizadorDaVersao(): Atualizador | null {
  return atualizador;
}

/** Leitura do estado da versão, sem hook (o `useVersaoNova` vem depois). */
export function estadoDaVersao(): { disponivel: boolean } {
  return { disponivel };
}

/** Só para testes: esquece o registro, a última verificação, a versão nova e o atualizador. */
export function __zerarVersao(): void {
  registro = null;
  ultimaVerificacao = null;
  disponivel = false;
  atualizador = null;
}

import { useSyncExternalStore } from "react";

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
/** Um *chunk* preguiçoso não carregou: a página precisa recarregar (`marcarAppQuebrado`). */
let appQuebrado = false;
let atualizador: Atualizador | null = null;

export type VersaoNova = { disponivel: boolean; appQuebrado: boolean; atualizar(): void };

const ouvintes = new Set<() => void>();
/** O estado que o `useVersaoNova` lê: o mesmo objeto até mudar, como pede o `useSyncExternalStore`. */
let foto: VersaoNova = criarFoto();

function criarFoto(): VersaoNova {
  return { disponivel, appQuebrado, atualizar };
}

function mudou(): void {
  foto = criarFoto();
  for (const f of [...ouvintes]) f();
}

/** O `location.reload()`, trocado nos testes (o do jsdom não pode ser espiado). */
let recarregar: () => void = () => window.location.reload();

/**
 * Com a versão nova esperando, o `skipWaiting` e o recarregar (pelo atualizador do registro); sem
 * ela (o app quebrado, sem SW novo), só recarrega: o SW serve o `index.html` que já tem.
 */
function atualizar(): void {
  if (disponivel && atualizador !== null) {
    // o recarregar acontece quando o SW novo assume; se falhar, recarrega mesmo assim
    atualizador(true).catch(() => recarregar());
    return;
  }
  recarregar();
}

function assinar(f: () => void): () => void {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}

function lerFoto(): VersaoNova {
  return foto;
}

/** A versão nova e o app quebrado, redesenhando quando mudam. */
export function useVersaoNova(): VersaoNova {
  return useSyncExternalStore(assinar, lerFoto, lerFoto);
}

/** O service worker novo terminou de instalar e espera a página pedir a troca. */
export function marcarVersaoNova(): void {
  disponivel = true;
  mudou();
}

/**
 * Um pedaço do app que esta página carregou sumiu do servidor e do pré-cache (o `vite:preloadError`
 * ou a rota preguiçosa que falhou, spec E6 §6.5): só recarregar traz o app inteiro de novo.
 */
export function marcarAppQuebrado(): void {
  appQuebrado = true;
  mudou();
}

/** Guarda a função de atualizar do registro (o `pwa.ts` a passa quando registra). */
export function definirAtualizador(f: Atualizador): void {
  atualizador = f;
}

/** A função de atualizar guardada, ou `null` sem registro (dev, vitrine, navegador sem SW). */
export function atualizadorDaVersao(): Atualizador | null {
  return atualizador;
}

/** Leitura do estado da versão, sem hook. */
export function estadoDaVersao(): { disponivel: boolean } {
  return { disponivel };
}

/** Só para testes: esquece o registro, a verificação, a versão nova, o app quebrado e o resto. */
export function __zerarVersao(): void {
  registro = null;
  ultimaVerificacao = null;
  disponivel = false;
  appQuebrado = false;
  atualizador = null;
  recarregar = () => window.location.reload();
  foto = criarFoto();
}

/** Só para testes: troca o `location.reload()` (o do jsdom não pode ser espiado). */
export function __trocarRecarregar(f: () => void): void {
  recarregar = f;
}

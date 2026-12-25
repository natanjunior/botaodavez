import { registerSW } from "virtual:pwa-register";
import {
  definirAtualizador,
  definirRegistro,
  marcarAppQuebrado,
  marcarVersaoNova,
} from "./versao.ts";

/**
 * O service worker do app (spec E6 §6.4): registrado só no build de produção (o `main.tsx` chama
 * isto com `import.meta.env.PROD`) e depois do `load`, para não disputar a rede com a primeira
 * tela. O SW novo fica esperando (`registerType: "prompt"`): a troca é só pela ATUALIZAR.
 */

/** De quanto em quanto tempo, com a página visível, o app procura uma versão nova. */
export const INTERVALO_VERIFICAR_MS = 1_800_000;

function registrar(): void {
  const atualizar = registerSW({
    immediate: true,
    onNeedRefresh: () => marcarVersaoNova(),
    onRegisteredSW: (_url, r) => {
      definirRegistro(r ?? null);
      if (!r) return;
      setInterval(() => {
        // oculta, a página não gasta rede: a próxima conferência visível pega a versão nova
        if (document.visibilityState !== "visible") return;
        // sem rede ou com o SW trocando, o `update()` rejeita: a próxima vez tenta de novo
        r.update().catch(() => {});
      }, INTERVALO_VERIFICAR_MS);
    },
  });
  definirAtualizador((recarregar) => atualizar(recarregar));
}

/** Registra o service worker depois do `load` (ou na hora, se a página já carregou). */
export function registrarPwa(): void {
  if (document.readyState === "complete") registrar();
  else window.addEventListener("load", registrar, { once: true });
}

/**
 * Um `import()` preguiçoso que não achou o *chunk* (o SW novo de outra aba tirou os antigos do
 * pré-cache, spec E6 §6.5): o Vite dispara `vite:preloadError` na `window` antes de lançar. Com o
 * `preventDefault`, o erro não sobe; a tela mostra "Atualize o app" (o `AvisoVersao`), e a rota que
 * não carregou cai no `errorComponent` (ver `rotas.tsx`). Vale em todo build, com ou sem SW: por
 * isso fica no carregar do módulo (o `main.tsx` o importa sempre), não no `registrarPwa`.
 */
function aoPreloadError(e: Event): void {
  e.preventDefault();
  marcarAppQuebrado();
}
window.addEventListener("vite:preloadError", aoPreloadError);

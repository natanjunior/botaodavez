import "./foco.css";

/**
 * Foco que o programa põe (devolver o foco, o toque no Safari, o cursor de volta ao campo): não rola
 * a página até o elemento e não pede o aro, que só aparece para quem navega pelo teclado.
 */
export function focar(el: HTMLElement | null | undefined): void {
  if (!el?.isConnected) return;
  el.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
}

/** Teclas de quem navega pelo teclado; uma letra digitada num campo não conta. */
const TECLAS_DE_NAVEGAR = new Set([
  "Tab",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Enter",
  " ",
  "Escape",
  "Home",
  "End",
  "PageUp",
  "PageDown",
]);

/**
 * Marca no `<html>` como a pessoa está mexendo (`data-modalidade`): `ponteiro` até a primeira
 * tecla de navegar, `teclado` depois dela, `ponteiro` de novo no próximo toque ou clique. O
 * `foco.css` só tira o aro do foco programático quando não é `teclado`. Devolve quem desinstala.
 */
export function instalarModalidade(doc: Document = document): () => void {
  const html = doc.documentElement;
  html.dataset.modalidade = "ponteiro";
  function aoTeclar(evento: KeyboardEvent) {
    if (TECLAS_DE_NAVEGAR.has(evento.key)) html.dataset.modalidade = "teclado";
  }
  function aoApontar() {
    html.dataset.modalidade = "ponteiro";
  }
  doc.addEventListener("keydown", aoTeclar, true);
  doc.addEventListener("pointerdown", aoApontar, true);
  return () => {
    doc.removeEventListener("keydown", aoTeclar, true);
    doc.removeEventListener("pointerdown", aoApontar, true);
  };
}

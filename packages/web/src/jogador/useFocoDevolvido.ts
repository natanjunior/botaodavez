import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { focar } from "../componentes/foco.ts";

/**
 * Se o elemento focado some com um retrato novo (a linha de quem saiu, a tecla de um módulo que
 * trocou), o foco cairia no `body`: leva-o à lista e, sem lista, ao título do bloco do momento
 * (nota "E4 · Linha removida…" do `DESIGN.md`, a mesma ordem do `devolverFoco` da `Confirmacao`).
 * `titulo` é o `<div>` em volta do módulo; o `Bloco` da E1 não muda.
 */
export function useFocoDevolvido(p: {
  lista: RefObject<HTMLElement | null>;
  titulo: RefObject<HTMLElement | null>;
  chave: unknown;
}): void {
  const ultimoFocado = useRef<Element | null>(null);
  const { lista, titulo, chave } = p;

  useEffect(() => {
    function aoFocar(evento: FocusEvent) {
      if (evento.target instanceof Element) ultimoFocado.current = evento.target;
    }
    document.addEventListener("focusin", aoFocar);
    return () => document.removeEventListener("focusin", aoFocar);
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: roda a cada retrato (`chave`)
  useLayoutEffect(() => {
    const ultimo = ultimoFocado.current;
    if (ultimo === null || ultimo.isConnected) return;
    if (document.activeElement !== document.body && document.activeElement !== null) return;
    const destinoLista = lista.current;
    if (destinoLista?.isConnected) {
      focar(destinoLista);
      return;
    }
    const destinoTitulo = titulo.current?.querySelector<HTMLElement>(".bloco-titulo");
    if (destinoTitulo) {
      destinoTitulo.tabIndex = -1;
      focar(destinoTitulo);
    }
  }, [chave]);
}

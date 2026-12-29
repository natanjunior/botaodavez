import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { focar } from "../componentes/foco.ts";

export type TeclaDoAtalho = "jogar" | "parar";

/** Quanto tempo a tecla da tela fica afundada depois do atalho (spec §6.7). */
export const AFUNDA_MS = 150;

const CAMPOS = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

function noCampo(alvo: EventTarget | null): boolean {
  return alvo instanceof Element && alvo.closest(CAMPOS) !== null;
}

/** Uma janela, o painel da sidebar (abaixo de 64rem) ou um menu (o ⋯ de um jogo) aberto. */
const janelaAberta = () =>
  document.querySelector('[role="alertdialog"], [role="dialog"], [role="menu"]') !== null;

/**
 * Os atalhos da mesa (spec §6.7, D-75): espaço = a tecla laranja, Esc = PARAR. Nunca valem com o
 * foco num campo, com uma janela, o painel da sidebar ou um menu aberto, nem com modificador (Alt, Ctrl, Meta, Shift); tecla
 * segurada não repete. Com o foco numa tecla, o espaço é dela (o navegador a aperta); o Esc vale
 * assim mesmo.
 *
 * O foco solto: depois de um clique pelo ponteiro numa tecla do `main`, se o foco ficou nela, ele
 * vai para o `main`. Assim o espaço seguinte joga, em vez de apertar de novo a tecla clicada; com o
 * foco levado pela própria ação (TROCAR JOGADORES, TIRAR, janelas), nada muda.
 */
export function useAtalhos(p: {
  /** null = o espaço não faz nada (travada, empate pendente, rodada em andamento). */
  espaco: (() => void) | null;
  esc: (() => void) | null;
  main: RefObject<HTMLElement | null>;
}): { afundada: TeclaDoAtalho | null } {
  const [afundada, setAfundada] = useState<TeclaDoAtalho | null>(null);
  // As ações mudam a cada render; os ouvintes do documento são instalados uma vez só.
  const acoes = useRef({ espaco: p.espaco, esc: p.esc });
  useLayoutEffect(() => {
    acoes.current = { espaco: p.espaco, esc: p.esc };
  });
  const { main } = p;

  useEffect(() => {
    let soltar: ReturnType<typeof setTimeout> | undefined;
    const afundar = (tecla: TeclaDoAtalho) => {
      clearTimeout(soltar);
      setAfundada(tecla);
      soltar = setTimeout(() => setAfundada(null), AFUNDA_MS);
    };

    const aoTeclar = (evento: KeyboardEvent) => {
      // `defaultPrevented`: a tecla já foi usada por outro (o Radix fecha a janela com o Esc num
      // ouvinte em captura e, no navegador, o React a tira do DOM antes de o evento chegar aqui).
      if (evento.defaultPrevented || evento.repeat || noCampo(evento.target) || janelaAberta()) {
        return;
      }
      // Com modificador a tecla é de outro (Alt+Espaço abre o menu da janela no Windows,
      // Ctrl+Espaço troca o idioma): nada de jogar nem parar sem querer.
      if (evento.altKey || evento.ctrlKey || evento.metaKey || evento.shiftKey) return;
      if (evento.code === "Space") {
        // Foco numa tecla só fica lá pelo teclado (o clique o solta): o espaço aperta aquela tecla.
        if (evento.target instanceof Element && evento.target.closest("button") !== null) return;
        evento.preventDefault();
        const espaco = acoes.current.espaco;
        if (espaco === null) return;
        espaco();
        afundar("jogar");
      } else if (evento.key === "Escape") {
        const esc = acoes.current.esc;
        if (esc === null) return;
        esc();
        afundar("parar");
      }
    };

    const soltos = new Set<ReturnType<typeof setTimeout>>();
    const aoClicar = (evento: MouseEvent) => {
      // `detail` 0 = clique do teclado (Enter ou espaço numa tecla): o foco fica.
      if (evento.detail === 0 || !(evento.target instanceof Element)) return;
      const tecla = evento.target.closest("button");
      const area = main.current;
      if (tecla === null || area === null || !area.contains(tecla)) return;
      const id = setTimeout(() => {
        soltos.delete(id);
        if (document.activeElement === tecla) focar(area);
      }, 0);
      soltos.add(id);
    };

    document.addEventListener("keydown", aoTeclar);
    document.addEventListener("click", aoClicar, true);
    return () => {
      document.removeEventListener("keydown", aoTeclar);
      document.removeEventListener("click", aoClicar, true);
      clearTimeout(soltar);
      for (const id of soltos) clearTimeout(id);
    };
  }, [main]);

  return { afundada };
}

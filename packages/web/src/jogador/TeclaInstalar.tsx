import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useInstalar } from "../aparelho/instalar.ts";
import { Bloco } from "../componentes/Bloco.tsx";
import { focar } from "../componentes/foco.ts";
import { Icone } from "../componentes/Icone.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import {
  FECHAR,
  INSTALAR_NO_IPHONE,
  INSTALAR_O_APP,
  PASSO_ADICIONAR,
  PASSO_COMPARTILHAR,
} from "./textos.ts";
import "./jogador.css";

/**
 * A tecla discreta no pé da entrada e da sala (D-86). No Android ela abre o pedido do navegador; no
 * iPhone, os dois passos do Safari. Onde não dá para instalar, não desenha nada.
 *
 * Quando a pessoa a usa e ela some (FECHAR, prompt respondido), o foco cairia no `body`: vai ao
 * título do primeiro bloco da tela (a mesma regra do `useFocoDevolvido`), ou ao título do painel do
 * avatar quando ela mora nele, pelo `focar` (sem rolar), sem puxá-lo de quem já foi para outro
 * lugar.
 */
export function TeclaInstalar() {
  const { plataforma, instalar, recusar } = useInstalar();
  const [aberto, setAberto] = useState(false);
  const idPassos = useId();
  const passos = useRef<HTMLDivElement>(null);
  const iphone = plataforma === "iphone";
  const raiz = useRef<HTMLDivElement>(null);
  /** O `main` da tela (ou o painel), guardado quando a pessoa usa a tecla: depois que ela some, não há `raiz`. */
  const devolverEm = useRef<HTMLElement | null>(null);
  const usar = () => {
    devolverEm.current = raiz.current?.closest("main, [role='dialog']") ?? null;
  };

  useLayoutEffect(() => {
    const tela = devolverEm.current;
    if (plataforma !== null || tela === null) return;
    devolverEm.current = null;
    if (document.activeElement !== null && document.activeElement !== document.body) return;
    const titulo = tela.querySelector<HTMLElement>(".bloco-titulo, [data-slot='sheet-title']");
    if (titulo === null) return;
    titulo.tabIndex = -1;
    focar(titulo);
  }, [plataforma]);

  // a tecla fica no pé da tela: os passos abrem abaixo dela, fora da vista
  useEffect(() => {
    if (aberto) passos.current?.scrollIntoView?.({ block: "nearest" });
  }, [aberto]);

  if (plataforma === null) return null;
  return (
    <div className="jogador-instalar" ref={raiz}>
      <Tecla
        cor="cinzaClara"
        aria-expanded={iphone ? aberto : undefined}
        aria-controls={iphone && aberto ? idPassos : undefined}
        onClick={() => {
          if (iphone) {
            setAberto((antes) => !antes);
            return;
          }
          usar();
          void instalar();
        }}
      >
        {INSTALAR_O_APP}
      </Tecla>
      {iphone && aberto && (
        <div id={idPassos} ref={passos}>
          <Bloco titulo={INSTALAR_NO_IPHONE}>
            <ol className="jogador-passos">
              <li>
                <Icone nome="compartilhar" />
                <span>{PASSO_COMPARTILHAR}</span>
              </li>
              <li>
                <span>{PASSO_ADICIONAR}</span>
              </li>
            </ol>
            <Tecla
              cor="cinzaClara"
              onClick={() => {
                usar();
                setAberto(false);
                recusar();
              }}
            >
              {FECHAR}
            </Tecla>
          </Bloco>
        </div>
      )}
    </div>
  );
}

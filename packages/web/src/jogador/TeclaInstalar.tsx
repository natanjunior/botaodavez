import { useEffect, useId, useRef, useState } from "react";
import { useInstalar } from "../aparelho/instalar.ts";
import { Bloco } from "../componentes/Bloco.tsx";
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
 */
export function TeclaInstalar() {
  const { plataforma, instalar, recusar } = useInstalar();
  const [aberto, setAberto] = useState(false);
  const idPassos = useId();
  const passos = useRef<HTMLDivElement>(null);
  const iphone = plataforma === "iphone";

  // a tecla fica no pé da tela: os passos abrem abaixo dela, fora da vista
  useEffect(() => {
    if (aberto) passos.current?.scrollIntoView?.({ block: "nearest" });
  }, [aberto]);

  if (plataforma === null) return null;
  return (
    <div className="jogador-instalar">
      <Tecla
        cor="cinzaClara"
        aria-expanded={iphone ? aberto : undefined}
        aria-controls={iphone && aberto ? idPassos : undefined}
        onClick={() => (iphone ? setAberto(true) : void instalar())}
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

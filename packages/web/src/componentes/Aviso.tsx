import type { ReactNode } from "react";
import { Icone, type NomeIcone } from "./Icone";
import { useAnuncio } from "./useAnuncio";
import "./Aviso.css";

export type TipoAviso = "info" | "alerta" | "certo" | "reconectando";

const ICONE: Record<TipoAviso, NomeIcone> = {
  info: "info",
  alerta: "alerta",
  certo: "certo",
  // O mesmo do sinal na lista.
  reconectando: "girar",
};

/**
 * Só o texto é anunciado: com a tecla na região, o leitor repetiria o nome dela a cada troca.
 * Pode ser montado já com o texto: a região viva nasce vazia e recebe o texto logo depois.
 */
export function Aviso({ tipo, texto, acao }: { tipo: TipoAviso; texto: string; acao?: ReactNode }) {
  const anuncio = useAnuncio(texto);
  return (
    <div className="aviso">
      <span className="aviso-janela">
        <Icone nome={ICONE[tipo]} tamanho={24} />
      </span>
      {/* Na tela desde o primeiro quadro; quem lê é a região viva, para não ouvir duas vezes. */}
      <p className="aviso-texto" aria-hidden="true">
        {texto}
      </p>
      <span className="sr-only" role="status">
        {anuncio}
      </span>
      {acao ? <div className="aviso-acao">{acao}</div> : null}
    </div>
  );
}

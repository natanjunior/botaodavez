import type { ReactNode } from "react";
import { Icone, type NomeIcone } from "./Icone";
import "./Aviso.css";

export type TipoAviso = "info" | "alerta" | "certo" | "reconectando";

const ICONE: Record<TipoAviso, NomeIcone> = {
  info: "info",
  alerta: "alerta",
  certo: "certo",
  // O mesmo do sinal na lista.
  reconectando: "girar",
};

/** Só o texto é anunciado: com a tecla na região, o leitor repetiria o nome dela a cada troca. */
export function Aviso({ tipo, texto, acao }: { tipo: TipoAviso; texto: string; acao?: ReactNode }) {
  return (
    <div className="aviso">
      <span className="aviso-janela">
        <Icone nome={ICONE[tipo]} tamanho={24} />
      </span>
      <p className="aviso-texto" role="status">
        {texto}
      </p>
      {acao ? <div className="aviso-acao">{acao}</div> : null}
    </div>
  );
}

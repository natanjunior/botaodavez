import { useNavigate } from "@tanstack/react-router";
import { AvisoVersao } from "../aparelho/AvisoVersao.tsx";
import { BarraTopo } from "./BarraTopo.tsx";
import { FormularioCodigo } from "./FormularioCodigo.tsx";
import { TeclaInstalar } from "./TeclaInstalar.tsx";
import "./jogador.css";
import "./entrada.css";

/** A rota `/`: a barra sem avatar e o card do código, sem conexão (D-102). */
export function TelaInicio() {
  const navegar = useNavigate();
  return (
    <main className="jogador entrada">
      <BarraTopo eu={null} />
      {/* sem conexão, sem rodada: recarregar aqui não tira ninguém de nada */}
      <AvisoVersao livre semRodada precisaAtualizar={false} />
      <FormularioCodigo
        aoEntrar={(codigo) => void navegar({ to: "/$codigo", params: { codigo } })}
      />
      <TeclaInstalar />
    </main>
  );
}

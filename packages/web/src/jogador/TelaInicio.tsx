import { useNavigate } from "@tanstack/react-router";
import { AvisoVersao } from "../aparelho/AvisoVersao.tsx";
import { FormularioCodigo } from "./FormularioCodigo.tsx";
import { TeclaInstalar } from "./TeclaInstalar.tsx";
import { NOME_PRODUTO } from "./textos.ts";

/** A rota `/`: só o formulário do código, sem conexão. */
export function TelaInicio() {
  const navegar = useNavigate();
  return (
    <main className="jogador">
      <h1 className="sr-only">{NOME_PRODUTO}</h1>
      {/* sem conexão, sem rodada: recarregar aqui não tira ninguém de nada */}
      <AvisoVersao livre semRodada precisaAtualizar={false} />
      <FormularioCodigo
        aoEntrar={(codigo) => void navegar({ to: "/$codigo", params: { codigo } })}
      />
      <TeclaInstalar />
    </main>
  );
}

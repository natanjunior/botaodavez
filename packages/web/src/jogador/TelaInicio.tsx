import { useNavigate } from "@tanstack/react-router";
import { FormularioCodigo } from "./FormularioCodigo.tsx";
import { NOME_PRODUTO } from "./textos.ts";

/** A rota `/`: só o formulário do código, sem conexão. */
export function TelaInicio() {
  const navegar = useNavigate();
  return (
    <main className="jogador">
      <h1 className="sr-only">{NOME_PRODUTO}</h1>
      <FormularioCodigo
        aoEntrar={(codigo) => void navegar({ to: "/$codigo", params: { codigo } })}
      />
    </main>
  );
}

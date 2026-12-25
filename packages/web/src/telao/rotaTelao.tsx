import { LINK_INVALIDO } from "./textos.ts";

/**
 * A rota do telão (`/t/<codigo>#<segredo>`), carregada por `lazyRouteComponent` no `rotas.tsx`.
 * Até a Task 15 montar a `TelaTelao`, todo link mostra que não vale.
 */
export function RotaTelao() {
  return (
    <main className="telao">
      <p>{LINK_INVALIDO}</p>
    </main>
  );
}

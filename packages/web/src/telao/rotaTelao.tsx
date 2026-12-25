/**
 * A rota do telão (`/t/<codigo>#<segredo>`), carregada por `lazyRouteComponent` no `rotas.tsx`.
 * Até a Task 15 montar a `TelaTelao`, todo link mostra que não vale.
 */
const LINK_INVALIDO = "Esse link de telão não vale mais. Peça o link novo na mesa.";

export function RotaTelao() {
  return (
    <main className="telao">
      <p>{LINK_INVALIDO}</p>
    </main>
  );
}

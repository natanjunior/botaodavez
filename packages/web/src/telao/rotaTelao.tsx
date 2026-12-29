/**
 * A rota do telão (`/t/<codigo>#<segredo>`), carregada por `lazyRouteComponent` no `rotas.tsx`.
 * O código e o segredo vêm do roteador (`getRouteApi` e `useLocation`), nunca do
 * `window.location`: com o `createMemoryHistory` dos testes, ele não segue a rota.
 */
import { normalizarCodigo } from "@bdv/domain";
import { getRouteApi, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { TelaTelao } from "./TelaTelao.tsx";
import { useChumboNaRaiz } from "./useChumboNaRaiz.ts";
// os utilitários do Tailwind do telão saem no CSS deste pedaço, não no inicial
import "./utilitarios.css";

const rotaTelao = getRouteApi("/t/$codigo");

/** O código em minúsculas vira o certo, mantendo o fragmento; inválido não conecta. */
export function RotaTelao() {
  const { codigo } = rotaTelao.useParams();
  // o TanStack Router guarda o `hash` sem o "#"
  const hash = useLocation({ select: (l) => l.hash });
  const navegar = useNavigate();
  const normalizado = normalizarCodigo(codigo);
  useChumboNaRaiz();

  useEffect(() => {
    if (normalizado !== null && normalizado !== codigo)
      void navegar({
        to: "/t/$codigo",
        params: { codigo: normalizado },
        hash: true,
        replace: true,
      });
  }, [codigo, normalizado, navegar]);

  if (normalizado === null) return <TelaTelao codigo={codigo} segredo={null} />;
  return <TelaTelao key={normalizado} codigo={normalizado} segredo={hash === "" ? null : hash} />;
}

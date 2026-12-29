/**
 * As rotas do organizador, carregadas por `lazyRouteComponent` no `rotas.tsx`: tudo daqui chega ao
 * `@supabase/auth-js`, que fica fora do pacote do celular. Os parâmetros vêm do `getRouteApi`,
 * sem importar o `rotas.tsx` (que importaria este arquivo de volta).
 */
import { normalizarCodigo } from "@bdv/domain";
import { getRouteApi, Outlet, useNavigate, useParams } from "@tanstack/react-router";
import { useEffect } from "react";
import { AvisoVersao } from "../aparelho/AvisoVersao.tsx";
import { Aviso } from "../componentes/Aviso.tsx";
import { PaginaOrganizador } from "./PaginaOrganizador.tsx";
import { sessaoDaPagina } from "./sessaoDaPagina.ts";
import { TelaMesa } from "./TelaMesa.tsx";
import { ESCOLHA_UM_JOGO, JOGO_NAO_EXISTE } from "./textos.ts";
// os utilitários do Tailwind da mesa saem no CSS deste pedaço, não no inicial
import "./utilitarios.css";

const rotaMesa = getRouteApi("/mesa/$codigo");

/**
 * A rota de layout de `/mesa` (M13): a página com a sidebar monta uma vez, e o `Outlet` troca só
 * o conteúdo. Ir de `/mesa` a `/mesa/X` ou de `/mesa/X` a `/mesa/Y` não remonta a sidebar.
 */
export function LayoutMesa() {
  const { codigo } = useParams({ strict: false });
  const codigoAtual = codigo === undefined ? null : normalizarCodigo(codigo);
  return (
    <PaginaOrganizador codigoAtual={codigoAtual}>
      <Outlet />
    </PaginaOrganizador>
  );
}

/** `/mesa`: a sidebar ao lado e o convite no centro. */
export function RotaJogos() {
  return (
    <>
      {/* sem mesa aberta, não há rodada: recarregar não tira ninguém de nada */}
      <AvisoVersao livre semRodada precisaAtualizar={false} />
      <p className="organizador-escolha">{ESCOLHA_UM_JOGO}</p>
    </>
  );
}

/** `/mesa/<codigo>`: o código em minúsculas vira o certo; inválido não conecta. */
export function RotaMesa() {
  const { codigo } = rotaMesa.useParams();
  const navegar = useNavigate();
  const normalizado = normalizarCodigo(codigo);

  useEffect(() => {
    if (normalizado !== null && normalizado !== codigo)
      void navegar({ to: "/mesa/$codigo", params: { codigo: normalizado }, replace: true });
  }, [codigo, normalizado, navegar]);

  return normalizado === null ? (
    <Aviso tipo="alerta" texto={JOGO_NAO_EXISTE} />
  ) : (
    // remonta a cada código: a conexão e o rascunho da mesa são de um jogo só
    <TelaMesa key={normalizado} codigo={normalizado} sessao={sessaoDaPagina()} />
  );
}

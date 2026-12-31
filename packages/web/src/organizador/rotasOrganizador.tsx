/**
 * As rotas do organizador, carregadas por `lazyRouteComponent` no `rotas.tsx`: tudo daqui chega ao
 * `@supabase/auth-js`, que fica fora do pacote do celular. Os parâmetros vêm do `getRouteApi`,
 * sem importar o `rotas.tsx` (que importaria este arquivo de volta).
 */
import { normalizarCodigo } from "@bdv/domain";
import { getRouteApi, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { Aviso } from "../componentes/Aviso.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import { criarApiJogos } from "./api.ts";
import { PaginaOrganizador } from "./PaginaOrganizador.tsx";
import { sessaoDaPagina } from "./sessaoDaPagina.ts";
import { TelaJogos } from "./TelaJogos.tsx";
import { TelaMesa } from "./TelaMesa.tsx";
import { JOGO_NAO_EXISTE, VOLTAR_AOS_JOGOS } from "./textos.ts";
// os utilitários do Tailwind da mesa saem no CSS deste pedaço, não no inicial
import "./utilitarios.css";

const rotaMesa = getRouteApi("/mesa/$codigo");

/**
 * A rota de layout de `/mesa` (M13): a página com a sidebar monta uma vez, e o `Outlet` troca só
 * o conteúdo. Ir de `/mesa` a `/mesa/X` ou de `/mesa/X` a `/mesa/Y` não remonta a sidebar.
 */
export function LayoutMesa() {
  return (
    <PaginaOrganizador>
      <Outlet />
    </PaginaOrganizador>
  );
}

/** `/mesa`: a tela JOGOS. */
export function RotaJogos() {
  const navegar = useNavigate();
  const api = useMemo(() => criarApiJogos({ sessao: sessaoDaPagina() }), []);

  return (
    <TelaJogos
      api={api}
      aoAbrir={(codigo) => void navegar({ to: "/mesa/$codigo", params: { codigo } })}
    />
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
    <Aviso
      tipo="alerta"
      texto={JOGO_NAO_EXISTE}
      acao={<Tecla onClick={() => void navegar({ to: "/mesa" })}>{VOLTAR_AOS_JOGOS}</Tecla>}
    />
  ) : (
    // remonta a cada código: a conexão e o rascunho da mesa são de um jogo só
    <TelaMesa key={normalizado} codigo={normalizado} sessao={sessaoDaPagina()} />
  );
}

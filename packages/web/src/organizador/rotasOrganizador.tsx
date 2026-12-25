/**
 * As rotas do organizador, carregadas por `lazyRouteComponent` no `rotas.tsx`: tudo daqui chega ao
 * `@supabase/auth-js`, que fica fora do pacote do celular. Os parâmetros vêm do `getRouteApi`,
 * sem importar o `rotas.tsx` (que importaria este arquivo de volta).
 */
import { normalizarCodigo } from "@bdv/domain";
import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { Aviso } from "../componentes/Aviso.tsx";
import { Bloco } from "../componentes/Bloco.tsx";
import { criarApiJogos } from "./api.ts";
import { PaginaOrganizador } from "./PaginaOrganizador.tsx";
import { sessaoDaPagina } from "./sessaoDaPagina.ts";
import { TelaJogos } from "./TelaJogos.tsx";
import { JOGO_NAO_EXISTE, MESA } from "./textos.ts";

const rotaMesa = getRouteApi("/mesa/$codigo");

/** `/mesa`: Meus jogos. */
export function RotaJogos() {
  const navegar = useNavigate();
  const api = useMemo(() => criarApiJogos({ sessao: sessaoDaPagina() }), []);

  return (
    <PaginaOrganizador voltar={false}>
      <TelaJogos
        api={api}
        aoAbrir={(codigo) => void navegar({ to: "/mesa/$codigo", params: { codigo } })}
      />
    </PaginaOrganizador>
  );
}

/** `/mesa/<codigo>`: o código em minúsculas vira o certo; inválido não conecta (a mesa chega na Task 8). */
export function RotaMesa() {
  const { codigo } = rotaMesa.useParams();
  const navegar = useNavigate();
  const normalizado = normalizarCodigo(codigo);

  useEffect(() => {
    if (normalizado !== null && normalizado !== codigo)
      void navegar({ to: "/mesa/$codigo", params: { codigo: normalizado }, replace: true });
  }, [codigo, normalizado, navegar]);

  return (
    <PaginaOrganizador voltar>
      {normalizado === null ? (
        <Aviso tipo="alerta" texto={JOGO_NAO_EXISTE} />
      ) : (
        <Bloco titulo={MESA}>
          <p>{normalizado}</p>
        </Bloco>
      )}
    </PaginaOrganizador>
  );
}

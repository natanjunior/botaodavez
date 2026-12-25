/**
 * As rotas do organizador, carregadas por `lazyRouteComponent` no `rotas.tsx`: tudo daqui chega ao
 * `@supabase/auth-js`, que fica fora do pacote do celular. Os parâmetros vêm do `getRouteApi`,
 * sem importar o `rotas.tsx` (que importaria este arquivo de volta).
 */
import { normalizarCodigo } from "@bdv/domain";
import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { Aviso } from "../componentes/Aviso.tsx";
import { Bloco } from "../componentes/Bloco.tsx";
import { PaginaOrganizador } from "./PaginaOrganizador.tsx";
import { JOGO_NAO_EXISTE, MESA, MEUS_JOGOS } from "./textos.ts";

const rotaMesa = getRouteApi("/mesa/$codigo");

/** `/mesa`: Meus jogos (a lista chega na Task 7). */
export function RotaJogos() {
  return (
    <PaginaOrganizador voltar={false}>
      <Bloco titulo={MEUS_JOGOS}>{null}</Bloco>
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

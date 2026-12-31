import { Link, useRouterState } from "@tanstack/react-router";
import LayoutGrid from "lucide-react/icons/layout-grid";
import { useState } from "react";
import { Confirmacao } from "../componentes/Confirmacao.tsx";
import { classesTecla, TampaTecla, Tecla } from "../componentes/Tecla.tsx";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  useSidebar,
} from "../componentes/ui/sidebar.tsx";
import { NOME_PRODUTO } from "../jogador/textos.ts";
import { sessaoDaPagina, useSessao } from "./sessaoDaPagina.ts";
import { JOGOS, SAIR, SAIR_DA_CONTA } from "./textos.ts";
import "./sidebar-jogos.css";

/**
 * A sidebar da mesa (spec R2 6.1): o nome do produto, a tecla JOGOS (afundada em `/mesa`, a tela
 * dos jogos) e, no pé, o e-mail e SAIR confirmado (N11, D-78).
 */
export function SidebarJogos() {
  // na janela estreita a sidebar é um painel: ir aos jogos o fecha
  const { setOpenMobile } = useSidebar();
  const estado = useSessao();
  const naTelaDeJogos = useRouterState({
    select: (s) => s.location.pathname.replace(/\/$/, "") === "/mesa",
  });
  const [sair, setSair] = useState(false);

  return (
    <Sidebar>
      <SidebarHeader className="sidebar-jogos-topo">
        <p className="sidebar-jogos-produto">{NOME_PRODUTO}</p>
      </SidebarHeader>
      <SidebarContent className="sidebar-jogos-conteudo">
        <Link
          to="/mesa"
          // sem o `exact`, o roteador marcaria a tecla também dentro de um jogo
          activeOptions={{ exact: true }}
          className={classesTecla({
            cor: "cinzaClara",
            altura: "p",
            pressionada: naTelaDeJogos,
            className: "sidebar-jogos-tecla",
          })}
          onClick={() => setOpenMobile(false)}
        >
          <TampaTecla>
            <LayoutGrid size="1.125rem" aria-hidden="true" />
            {JOGOS}
          </TampaTecla>
        </Link>
      </SidebarContent>
      <SidebarFooter className="sidebar-jogos-pe">
        {estado.tipo === "com" && <p className="sidebar-jogos-email">{estado.email}</p>}
        <Tecla
          cor="cinzaClara"
          altura="p"
          className="sidebar-jogos-tecla"
          onClick={() => setSair(true)}
        >
          {SAIR}
        </Tecla>
      </SidebarFooter>
      {sair && (
        <Confirmacao
          aberta
          onFechar={() => setSair(false)}
          titulo={SAIR_DA_CONTA.titulo}
          consequencia={SAIR_DA_CONTA.consequencia}
          textoConfirmar={SAIR_DA_CONTA.confirmar}
          // Só a sessão deste aparelho (D-78); com ela fora, o portão mostra o login.
          onConfirmar={() =>
            void sessaoDaPagina()
              .sair()
              .catch(() => {})
          }
        />
      )}
    </Sidebar>
  );
}

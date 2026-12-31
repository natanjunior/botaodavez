import type { ReactNode } from "react";
import { DisplayLista } from "../componentes/DisplayLista.tsx";
import { ProvedorToast } from "../componentes/Toast.tsx";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "../componentes/ui/sidebar.tsx";
import { NOME_PRODUTO } from "../jogador/textos.ts";
import { SidebarJogos } from "./SidebarJogos.tsx";
import { sessaoDaPagina, useSessao } from "./sessaoDaPagina.ts";
import { TelaLogin } from "./TelaLogin.tsx";
import { MESA } from "./textos.ts";
import "./organizador.css";

/** O gatilho do painel da sidebar, só abaixo de 64rem (o modo da própria sidebar). */
function GatilhoDaSidebar() {
  const { isMobile } = useSidebar();
  return isMobile ? <SidebarTrigger className="organizador-gatilho" /> : null;
}

/**
 * A página do organizador (`/mesa` e `/mesa/<codigo>`), montada uma vez pela rota de layout: o
 * portão da sessão e, com ela, a sidebar e o conteúdo da rota ao lado (R1 §7.5). Sem
 * sessão, o login fica no lugar do conteúdo e a URL não muda: entrar mostra a mesma tela (D-78).
 */
export function PaginaOrganizador({ children }: { children: ReactNode }) {
  const estado = useSessao();
  // Só antes da sessão: com ela, a sidebar já diz o produto e o card JOGO, o nome do jogo (R2 §6.3).
  const cabecalho = (
    <header className="organizador-cabecalho">
      <h1 className="organizador-titulo">{NOME_PRODUTO}</h1>
    </header>
  );

  return (
    <main className="organizador">
      {estado.tipo === "carregando" && (
        <div className="organizador-conteudo">
          {cabecalho}
          <DisplayLista rotulo={MESA} itens={[]} vazio="" carregando />
        </div>
      )}
      {estado.tipo === "sem" && (
        <div className="organizador-conteudo">
          {cabecalho}
          <TelaLogin sessao={sessaoDaPagina()} />
        </div>
      )}
      {estado.tipo === "com" && (
        <ProvedorToast>
          <SidebarProvider>
            <SidebarJogos />
            <SidebarInset>
              <div className="organizador-conteudo">
                <GatilhoDaSidebar />
                {children}
              </div>
            </SidebarInset>
          </SidebarProvider>
        </ProvedorToast>
      )}
    </main>
  );
}

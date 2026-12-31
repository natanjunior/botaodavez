import { createContext, type ReactNode, type RefObject, useContext, useRef } from "react";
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

const Contexto = createContext<RefObject<HTMLElement | null> | null>(null);

/** O `main` da página, para onde vai o foco que ficou solto (Task 12). Fora da página, um ref vazio. */
export function useMainDaPagina(): RefObject<HTMLElement | null> {
  const solto = useRef<HTMLElement | null>(null);
  return useContext(Contexto) ?? solto;
}

/** O gatilho do painel da sidebar, só abaixo de 64rem (o modo da própria sidebar). */
function GatilhoDaSidebar() {
  const { isMobile } = useSidebar();
  return isMobile ? <SidebarTrigger className="organizador-gatilho" /> : null;
}

/**
 * A página do organizador (`/mesa` e `/mesa/<codigo>`), montada uma vez pela rota de layout: o
 * portão da sessão e, com ela, a sidebar e o conteúdo da rota ao lado (R1 §7.5). Sem
 * sessão, o login fica no lugar do conteúdo e a URL não muda: entrar mostra a mesma tela (D-78).
 * O `main` é um só e recebe o foco que ficou solto.
 */
export function PaginaOrganizador({ children }: { children: ReactNode }) {
  const estado = useSessao();
  const main = useRef<HTMLElement | null>(null);
  // Só antes da sessão: com ela, a sidebar já diz o produto e o card JOGO, o nome do jogo (R2 §6.3).
  const cabecalho = (
    <header className="organizador-cabecalho">
      <h1 className="organizador-titulo">{NOME_PRODUTO}</h1>
    </header>
  );

  return (
    <main ref={main} tabIndex={-1} className="organizador">
      <Contexto.Provider value={main}>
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
      </Contexto.Provider>
    </main>
  );
}

import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { DisplayLista } from "../componentes/DisplayLista.tsx";
import { ProvedorToast } from "../componentes/Toast.tsx";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "../componentes/ui/sidebar.tsx";
import { NOME_PRODUTO } from "../jogador/textos.ts";
import type { ApiJogos } from "./api.ts";
import { JogoAbertoProvider } from "./jogoAberto.tsx";
import { SidebarJogos } from "./SidebarJogos.tsx";
import { sessaoDaPagina, useSessao } from "./sessaoDaPagina.ts";
import { TelaLogin } from "./TelaLogin.tsx";
import { MESA } from "./textos.ts";
import "./organizador.css";

type ContextoPagina = {
  definirTitulo(nome: string | null): void;
  main: RefObject<HTMLElement | null>;
};

const Contexto = createContext<ContextoPagina | null>(null);

/** A tela informa o nome do jogo para o `h1` do cabeçalho; `null` (ou desmontar) volta ao do produto. */
export function useTituloDaPagina(nome: string | null): void {
  const contexto = useContext(Contexto);
  useEffect(() => {
    if (contexto === null) return;
    contexto.definirTitulo(nome);
    return () => contexto.definirTitulo(null);
  }, [contexto, nome]);
}

/** O `main` da página, para onde vai o foco que ficou solto (Task 12). Fora da página, um ref vazio. */
export function useMainDaPagina(): RefObject<HTMLElement | null> {
  const solto = useRef<HTMLElement | null>(null);
  return useContext(Contexto)?.main ?? solto;
}

/** O gatilho do painel da sidebar, só abaixo de 64rem (o modo da própria sidebar). */
function GatilhoDaSidebar() {
  const { isMobile } = useSidebar();
  return isMobile ? <SidebarTrigger className="organizador-gatilho" /> : null;
}

/**
 * A página do organizador (`/mesa` e `/mesa/<codigo>`), montada uma vez pela rota de layout: o
 * portão da sessão e, com ela, a sidebar MEUS JOGOS e o conteúdo da rota ao lado (R1 §7.5). Sem
 * sessão, o login fica no lugar do conteúdo e a URL não muda: entrar mostra a mesma tela (D-78).
 * O `main` é um só e recebe o foco que ficou solto.
 */
export function PaginaOrganizador({
  codigoAtual,
  apiJogos,
  children,
}: {
  codigoAtual: string | null;
  /** Os testes passam uma falsa para a sidebar nunca fazer `fetch` de verdade. */
  apiJogos?: ApiJogos;
  children: ReactNode;
}) {
  const estado = useSessao();
  const main = useRef<HTMLElement | null>(null);
  const [titulo, setTitulo] = useState<string | null>(null);
  const contexto = useMemo<ContextoPagina>(() => ({ definirTitulo: setTitulo, main }), []);
  const cabecalho = (gatilho: boolean) => (
    <header className="organizador-cabecalho">
      {gatilho && <GatilhoDaSidebar />}
      <h1 className="organizador-titulo">{titulo ?? NOME_PRODUTO}</h1>
    </header>
  );

  return (
    <main ref={main} tabIndex={-1} className="organizador">
      <Contexto.Provider value={contexto}>
        {estado.tipo === "carregando" && (
          <div className="organizador-conteudo">
            {cabecalho(false)}
            <DisplayLista rotulo={MESA} itens={[]} vazio="" carregando />
          </div>
        )}
        {estado.tipo === "sem" && (
          <div className="organizador-conteudo">
            {cabecalho(false)}
            <TelaLogin sessao={sessaoDaPagina()} />
          </div>
        )}
        {estado.tipo === "com" && (
          <ProvedorToast>
            <JogoAbertoProvider>
              <SidebarProvider>
                <SidebarJogos
                  codigoAtual={codigoAtual}
                  {...(apiJogos === undefined ? {} : { api: apiJogos })}
                />
                <SidebarInset>
                  <div className="organizador-conteudo">
                    {cabecalho(true)}
                    {children}
                  </div>
                </SidebarInset>
              </SidebarProvider>
            </JogoAbertoProvider>
          </ProvedorToast>
        )}
      </Contexto.Provider>
    </main>
  );
}

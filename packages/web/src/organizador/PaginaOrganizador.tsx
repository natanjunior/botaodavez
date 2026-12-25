import { useNavigate } from "@tanstack/react-router";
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
import { Tecla } from "../componentes/Tecla.tsx";
import { NOME_PRODUTO } from "../jogador/textos.ts";
import { sessaoDaPagina, useSessao } from "./sessaoDaPagina.ts";
import { TelaLogin } from "./TelaLogin.tsx";
import { MESA, SAIR, VOLTAR_AOS_JOGOS } from "./textos.ts";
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

/**
 * A página do organizador (`/mesa` e `/mesa/<codigo>`): o cabeçalho e o portão da sessão. Sem
 * sessão, o login fica no lugar do conteúdo e a URL não muda: entrar mostra a mesma tela (D-78).
 */
export function PaginaOrganizador({ voltar, children }: { voltar: boolean; children: ReactNode }) {
  const estado = useSessao();
  const navegar = useNavigate();
  const main = useRef<HTMLElement | null>(null);
  const [titulo, setTitulo] = useState<string | null>(null);
  const contexto = useMemo<ContextoPagina>(() => ({ definirTitulo: setTitulo, main }), []);
  const comSessao = estado.tipo === "com";

  return (
    <main ref={main} tabIndex={-1} className="organizador">
      <header className="organizador-cabecalho">
        <h1 className="organizador-titulo">{titulo ?? NOME_PRODUTO}</h1>
        {comSessao && (
          <div className="organizador-teclas">
            {voltar && (
              <Tecla cor="cinzaClara" altura="p" onClick={() => void navegar({ to: "/mesa" })}>
                {VOLTAR_AOS_JOGOS}
              </Tecla>
            )}
            <Tecla
              cor="cinzaClara"
              altura="p"
              onClick={() => {
                // Sem confirmação: entrar de novo devolve tudo. Só a sessão deste aparelho (D-78).
                sessaoDaPagina()
                  .sair()
                  .catch(() => {});
              }}
            >
              {SAIR}
            </Tecla>
          </div>
        )}
      </header>
      <Contexto.Provider value={contexto}>
        {estado.tipo === "carregando" && (
          <DisplayLista rotulo={MESA} itens={[]} vazio="" carregando />
        )}
        {estado.tipo === "sem" && <TelaLogin sessao={sessaoDaPagina()} />}
        {comSessao && children}
      </Contexto.Provider>
    </main>
  );
}

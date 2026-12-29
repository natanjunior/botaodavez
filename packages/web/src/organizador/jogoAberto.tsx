import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react";

export type JogoAberto = { codigo: string; nome: string; encerrado: boolean };

type Contexto = { jogo: JogoAberto | null; anunciar(jogo: JogoAberto | null): void };

const ContextoJogoAberto = createContext<Contexto | null>(null);

/**
 * O jogo aberto na mesa, anunciado pela `TelaMesa` e lido pela sidebar (MEUS JOGOS): a lista
 * relê quando o nome ou o encerrado do jogo aberto mudam, sem reler logo depois do comando.
 */
export function JogoAbertoProvider({ children }: { children: ReactNode }) {
  const [jogo, anunciar] = useState<JogoAberto | null>(null);
  const valor = useMemo(() => ({ jogo, anunciar }), [jogo]);
  return <ContextoJogoAberto.Provider value={valor}>{children}</ContextoJogoAberto.Provider>;
}

/** A tela da mesa anuncia o jogo dela; `null` (ou desmontar) diz que nenhum está aberto. */
export function useAnunciarJogoAberto(jogo: JogoAberto | null): void {
  const anunciar = useContext(ContextoJogoAberto)?.anunciar;
  const codigo = jogo?.codigo;
  const nome = jogo?.nome;
  const encerrado = jogo?.encerrado;
  useEffect(() => {
    if (anunciar === undefined) return;
    anunciar(
      codigo === undefined || nome === undefined || encerrado === undefined
        ? null
        : { codigo, nome, encerrado },
    );
  }, [anunciar, codigo, nome, encerrado]);
  useEffect(() => {
    if (anunciar === undefined) return;
    return () => anunciar(null);
  }, [anunciar]);
}

/** O jogo aberto agora, ou `null`; fora do provedor, sempre `null`. */
export function useJogoAberto(): JogoAberto | null {
  return useContext(ContextoJogoAberto)?.jogo ?? null;
}

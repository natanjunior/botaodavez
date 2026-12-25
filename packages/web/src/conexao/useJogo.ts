import type { MensagemCliente, Ola, Recusa, Retrato } from "@bdv/domain";
import { useCallback, useEffect, useRef, useState } from "react";
import { type Conexao, criarConexao, type EstadoConexao } from "./conexao.ts";

export type Jogo = {
  retrato: Retrato | null;
  estado: EstadoConexao;
  /** O código do último fechamento, ou `null` se a conexão está aberta ou nunca fechou. */
  fechamento: number | null;
  enviar(m: MensagemCliente): boolean;
  ultimaRecusa: Recusa | null;
};

/** Sem `VITE_URL_SERVIDOR`, o servidor é a própria origem da página. */
function urlPadrao(): string {
  return import.meta.env.VITE_URL_SERVIDOR || window.location.origin;
}

/** Abre a conexão do jogo `codigo` enquanto o componente estiver montado. */
export function useJogo(p: {
  codigo: string;
  /** Pode ser assíncrono: a mesa busca o JWT renovado a cada abertura. */
  ola: () => Ola | Promise<Ola>;
  urlServidor?: string;
  WebSocket?: typeof WebSocket;
}): Jogo {
  const { codigo, urlServidor, WebSocket } = p;
  const ola = useRef(p.ola);
  ola.current = p.ola;
  const conexao = useRef<Conexao | null>(null);
  const [retrato, setRetrato] = useState<Retrato | null>(null);
  const [estado, setEstado] = useState<EstadoConexao>("conectando");
  const [fechamento, setFechamento] = useState<number | null>(null);
  const [ultimaRecusa, setUltimaRecusa] = useState<Recusa | null>(null);

  useEffect(() => {
    setRetrato(null);
    setEstado("conectando");
    setFechamento(null);
    setUltimaRecusa(null);
    const c = criarConexao({
      urlServidor: urlServidor ?? urlPadrao(),
      codigo,
      ola: () => ola.current(),
      ...(WebSocket === undefined ? {} : { WebSocket }),
    });
    conexao.current = c;
    c.ouvir((m) => {
      if (m.tipo === "retrato") setRetrato(m.retrato);
      else if (m.tipo === "recusa") setUltimaRecusa(m.recusa);
    });
    c.aoMudarEstado((e, codigoFechamento) => {
      setEstado(e);
      setFechamento(codigoFechamento);
    });
    return () => {
      conexao.current = null;
      c.fechar();
    };
  }, [codigo, urlServidor, WebSocket]);

  const enviar = useCallback((m: MensagemCliente) => conexao.current?.enviar(m) ?? false, []);

  return { retrato, estado, fechamento, enviar, ultimaRecusa };
}

import type { MensagemCliente, MensagemServidor, Ola, Recusa, Retrato } from "@bdv/domain";
import { useCallback, useEffect, useRef, useState } from "react";
import { pedirVerificacao } from "../aparelho/versao.ts";
import { type Conexao, criarConexao, type EstadoConexao, type MetaMensagem } from "./conexao.ts";

/** A recusa com um contador: `n` sobe a cada recusa, mesmo de código igual. */
export type RecusaContada = Recusa & { n: number };
/** O último `{tipo:"erro"}` do servidor, contado como a recusa. */
export type ErroContado = {
  erro: Extract<MensagemServidor, { tipo: "erro" }>["erro"];
  esperarMs?: number;
  n: number;
};

export type Jogo = {
  retrato: Retrato | null;
  // Sem `chegada`: a chegada que importa é a do retrato que trouxe a rodada, e ela mora na
  // memória da página (`chegadaDaRodada`, Task 5), gravada no `aoRetrato` pelo `meta.chegada`.
  /** Número da conexão em que `retrato` chegou; 0 antes do primeiro. */
  conexaoN: number;
  estado: EstadoConexao;
  /** A `gravacao` do envelope do último retrato; `null` antes do primeiro e a cada nova conexão do efeito. */
  gravacao: Gravacao;
  /** O código do último fechamento, ou `null` se a conexão está aberta ou nunca fechou. */
  fechamento: number | null;
  enviar(m: MensagemCliente): boolean;
  /** `n` sobe a cada recusa, mesmo de código igual, e nunca volta (nem no `reabrir`). */
  ultimaRecusa: RecusaContada | null;
  /** Idem. */
  ultimoErro: ErroContado | null;
  suspender(): void;
  retomar(): void;
  /** Fecha e abre uma conexão nova (token trocado, mesmo código digitado de novo). */
  reabrir(): void;
  /**
   * Chegou um retrato de tipo que este cliente não conhece: o app precisa da versão nova. Volta a
   * `false` com um retrato conhecido e no `reabrir`.
   */
  precisaAtualizar: boolean;
  /** Abre um socket novo na hora, se der (ver `Conexao.tentarAgora`); `true` se agiu. */
  tentarAgora(): boolean;
  /** O fim da espera de um 4429 em curso (`Date.now()`), lido a cada mudança da conexão. */
  esperaLimiteAte: number | null;
  /** Sobe a cada mudança da conexão, mesmo repetida (mesmo estado e mesmo código). */
  mudancas: number;
  /** O `Date.now()` em que o retrato foi zerado: a montagem e cada `reabrir`. */
  inicioSemRetrato: number;
};

export type Gravacao = "ok" | "atrasada" | "falhou" | null;

type RetratoDaConexao = { retrato: Retrato | null; conexaoN: number; gravacao: Gravacao };

const SEM_RETRATO: RetratoDaConexao = { retrato: null, conexaoN: 0, gravacao: null };

/** Sem `VITE_URL_SERVIDOR`, o servidor é a própria origem da página. */
export function urlDoServidor(): string {
  return import.meta.env.VITE_URL_SERVIDOR || window.location.origin;
}

/** Abre a conexão do jogo `codigo` enquanto o componente estiver montado. */
export function useJogo(p: {
  codigo: string;
  /** Pode ser assíncrono: a mesa busca o JWT renovado a cada abertura. */
  ola: () => Ola | Promise<Ola>;
  /** Chamado no ouvinte, fora do React e antes de o retrato virar estado. */
  aoRetrato?: (r: Retrato, meta: MetaMensagem) => void;
  /** Chamado no ouvinte a cada mudança da conexão, mesmo repetida (dois 4401 seguidos: duas vezes). */
  aoMudarEstado?: (e: EstadoConexao, codigoFechamento: number | null) => void;
  urlServidor?: string;
  WebSocket?: typeof WebSocket;
}): Jogo {
  const { codigo, urlServidor, WebSocket } = p;
  const ola = useRef(p.ola);
  ola.current = p.ola;
  const aoRetrato = useRef(p.aoRetrato);
  aoRetrato.current = p.aoRetrato;
  const aoMudarEstado = useRef(p.aoMudarEstado);
  aoMudarEstado.current = p.aoMudarEstado;
  const conexao = useRef<Conexao | null>(null);
  /** Os contadores de recusa e de erro: nunca zeram, nem no `reabrir` nem na troca de código. */
  const contagem = useRef({ recusas: 0, erros: 0 });
  const [{ retrato, conexaoN, gravacao }, setRetrato] = useState<RetratoDaConexao>(SEM_RETRATO);
  const [estado, setEstado] = useState<EstadoConexao>("conectando");
  const [fechamento, setFechamento] = useState<number | null>(null);
  const [ultimaRecusa, setUltimaRecusa] = useState<RecusaContada | null>(null);
  const [ultimoErro, setUltimoErro] = useState<ErroContado | null>(null);
  const [aberturas, setAberturas] = useState(0);
  const [precisaAtualizar, setPrecisaAtualizar] = useState(false);
  const [esperaLimiteAte, setEsperaLimiteAte] = useState<number | null>(null);
  const [mudancas, setMudancas] = useState(0);
  const [inicioSemRetrato, setInicioSemRetrato] = useState(() => Date.now());

  // biome-ignore lint/correctness/useExhaustiveDependencies: `aberturas` só existe para reabrir
  useEffect(() => {
    setRetrato(SEM_RETRATO);
    setEstado("conectando");
    setFechamento(null);
    setUltimaRecusa(null);
    setUltimoErro(null);
    setPrecisaAtualizar(false);
    setEsperaLimiteAte(null);
    setInicioSemRetrato(Date.now());
    const c = criarConexao({
      urlServidor: urlServidor ?? urlDoServidor(),
      codigo,
      ola: () => ola.current(),
      aoTipoDesconhecido() {
        setPrecisaAtualizar(true);
        pedirVerificacao();
      },
      ...(WebSocket === undefined ? {} : { WebSocket }),
    });
    conexao.current = c;
    c.ouvir((m, meta) => {
      if (m.tipo === "retrato") {
        aoRetrato.current?.(m.retrato, meta);
        setPrecisaAtualizar(false);
        setRetrato({ retrato: m.retrato, conexaoN: meta.conexao, gravacao: m.gravacao });
      } else if (m.tipo === "recusa") {
        contagem.current.recusas += 1;
        setUltimaRecusa({ ...m.recusa, n: contagem.current.recusas });
      } else if (m.tipo === "erro") {
        contagem.current.erros += 1;
        const n = contagem.current.erros;
        setUltimoErro(
          m.esperarMs === undefined
            ? { erro: m.erro, n }
            : { erro: m.erro, esperarMs: m.esperarMs, n },
        );
      }
    });
    c.aoMudarEstado((e, codigoFechamento) => {
      setEstado(e);
      setFechamento(codigoFechamento);
      setEsperaLimiteAte(c.esperaLimiteAte());
      setMudancas((n) => n + 1);
      aoMudarEstado.current?.(e, codigoFechamento);
    });
    // Um ouvinte de `online` só por tela (M13): celular, mesa e telão. Oculta, a conexão está
    // suspensa e o `tentarAgora` não age; ao voltar, quem reconecta é o `retomar`.
    const aoFicarEmLinha = () => {
      if (document.visibilityState === "visible") c.tentarAgora();
    };
    window.addEventListener("online", aoFicarEmLinha);
    return () => {
      window.removeEventListener("online", aoFicarEmLinha);
      conexao.current = null;
      c.fechar();
    };
  }, [codigo, urlServidor, WebSocket, aberturas]);

  const enviar = useCallback((m: MensagemCliente) => conexao.current?.enviar(m) ?? false, []);
  const suspender = useCallback(() => conexao.current?.suspender(), []);
  const retomar = useCallback(() => conexao.current?.retomar(), []);
  const reabrir = useCallback(() => setAberturas((n) => n + 1), []);
  const tentarAgora = useCallback(() => conexao.current?.tentarAgora() ?? false, []);

  return {
    retrato,
    conexaoN,
    estado,
    gravacao,
    fechamento,
    enviar,
    ultimaRecusa,
    ultimoErro,
    suspender,
    retomar,
    reabrir,
    precisaAtualizar,
    tentarAgora,
    esperaLimiteAte,
    mudancas,
    inicioSemRetrato,
  };
}

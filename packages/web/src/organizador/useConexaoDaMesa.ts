import { FECHAMENTO, type MensagemCliente } from "@bdv/domain";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { olaDaMesa } from "../conexao/ola.ts";
import { type ErroContado, type Jogo, useJogo } from "../conexao/useJogo.ts";
import { type SemConexao, useSemConexao } from "../conexao/useSemConexao.ts";
import { chaveDaMesa, memoriaDe, registrarRetrato } from "../jogador/memoriaDaPagina.ts";
import { PRAZO_JWT_MS } from "./constantesSessao.ts";
import { destinoDaRecusa } from "./recusas.ts";
import type { Sessao } from "./sessao.ts";
import { RECUSA_GENERICA, SEM_CONEXAO, textoDoErroApi } from "./textos.ts";

export type SituacaoMesa =
  | "conectando"
  | "aberta"
  | "reconectando"
  | "naoExiste"
  | "apagado"
  | "erroPrograma";

export type ConexaoDaMesa = {
  jogo: Jogo;
  situacao: SituacaoMesa;
  /** Manda e marca a recusa que este envio pode causar (como o `useRecusaDoComando`). */
  comandar(m: MensagemCliente): boolean;
  /** O aviso a mostrar: a recusa genérica, o `ultimoErro` do `useJogo` ou o envio sem conexão; null sem nada. */
  recusaGenerica: string | null;
  /** A última recusa `nomeInvalido` do `renomearJogo`, contada, ou null. */
  nomeInvalido: number | null;
  /**
   * `jogo.estado === "aberta"` **e** já chegou um retrato nesta conexão. Entre o `onopen` e o
   * primeiro retrato o `ola` assíncrono pode não ter saído, e o `enviar` devolveria `false`.
   */
  conectada: boolean;
  /**
   * A T11 da mesa (spec E6 §6.6): a situação `"conectando"` passa pela mesma regra das outras
   * telas com jogo. No N1 da E5 (o `jwt()` nulo por rede), o `ola` rejeita e a conexão tenta de
   * novo sem nunca um retrato: aos 10 s, a T11 no lugar do "Carregando…" para sempre.
   */
  semConexao: SemConexao;
};

/**
 * O texto do `{tipo:"erro"}` do servidor na mesa. `bancoIndisponivel` e `naoAutenticado` vêm
 * junto de um fechamento: o "Reconectando…" e a renovação já tratam, sem aviso a mais.
 */
function textoDoErro(erro: ErroContado["erro"]): string | null {
  switch (erro) {
    case "limite":
      return textoDoErroApi("limite");
    case "mensagemInvalida":
    case "interno":
      return RECUSA_GENERICA;
    default:
      return null;
  }
}

/**
 * A conexão da mesa (spec §6.4): o `ola` com o JWT da sessão a cada abertura, a renovação no
 * 4401 (e a saída no segundo 4401 seguido, sem "Reconectando…" em laço), a memória da página e
 * as recusas dos comandos desta mesa. Não suspende com a página oculta: a mesa fica oculta
 * quando o organizador olha a aba do telão.
 */
export function useConexaoDaMesa(p: {
  codigo: string;
  sessao: Pick<Sessao, "jwt" | "renovar" | "sair" | "estado">;
  WebSocket?: typeof WebSocket;
  urlServidor?: string;
}): ConexaoDaMesa {
  const { codigo, WebSocket, urlServidor } = p;
  const sessao = useRef(p.sessao);
  sessao.current = p.sessao;
  /** Já houve um 4401 (e a renovação) desde o último retrato: o próximo sai da sessão. */
  const renovouSemRetrato = useRef(false);
  const [retratoNestaConexao, setRetratoNestaConexao] = useState(false);
  const ola = useMemo(() => olaDaMesa({ jwt: () => sessao.current.jwt(PRAZO_JWT_MS) }), []);

  const jogo = useJogo({
    codigo,
    ola,
    aoRetrato(r, meta) {
      registrarRetrato(memoriaDe(chaveDaMesa(codigo)), r, meta);
      renovouSemRetrato.current = false;
      setRetratoNestaConexao(true);
    },
    aoMudarEstado(e, codigoFechamento) {
      if (e !== "aberta") setRetratoNestaConexao(false);
      if (codigoFechamento !== FECHAMENTO.naoAutenticado) return;
      if (renovouSemRetrato.current) {
        // O JWT renovado também não valeu: o portão mostra o login no lugar da mesa (D-78).
        sessao.current.sair().catch(() => {});
        return;
      }
      renovouSemRetrato.current = true;
      // `null` não sai daqui: com erro de credencial a própria `renovar()` já saiu; sem rede, a
      // sessão continua e a conexão tenta de novo (com a espera mínima do `olaDaMesa`).
      sessao.current.renovar().catch(() => {});
    },
    ...(WebSocket === undefined ? {} : { WebSocket }),
    ...(urlServidor === undefined ? {} : { urlServidor }),
  });

  const semConexao = useSemConexao(jogo);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nomeInvalido, setNomeInvalido] = useState<number | null>(null);
  /** O `n` da última recusa no instante do último envio; `null` antes de qualquer comando. */
  const marca = useRef<number | null>(null);
  const nRecusa = useRef(0);
  nRecusa.current = jogo.ultimaRecusa?.n ?? 0;
  const { enviar, ultimaRecusa, ultimoErro } = jogo;

  useEffect(() => {
    if (ultimaRecusa === null || marca.current === null || ultimaRecusa.n <= marca.current) return;
    const destino = destinoDaRecusa(ultimaRecusa.codigo);
    if (destino === "nomeInvalido") setNomeInvalido(ultimaRecusa.n);
    else if (destino === "generica") setAviso(RECUSA_GENERICA);
  }, [ultimaRecusa]);

  useEffect(() => {
    if (ultimoErro === null) return;
    const texto = textoDoErro(ultimoErro.erro);
    if (texto !== null) setAviso(texto);
  }, [ultimoErro]);

  const comandar = useCallback(
    (m: MensagemCliente) => {
      marca.current = nRecusa.current;
      const enviou = enviar(m);
      // Corrida rara entre o `onclose` e o render: a tecla nunca fica muda.
      setAviso(enviou ? null : SEM_CONEXAO);
      return enviou;
    },
    [enviar],
  );

  return {
    jogo,
    situacao: situacaoDa(jogo),
    comandar,
    recusaGenerica: aviso,
    nomeInvalido,
    conectada: jogo.estado === "aberta" && retratoNestaConexao,
    semConexao,
  };
}

function situacaoDa(jogo: Jogo): SituacaoMesa {
  if (jogo.fechamento === FECHAMENTO.naoExiste) return "naoExiste";
  if (jogo.fechamento === FECHAMENTO.apagado) return "apagado";
  if (jogo.fechamento === FECHAMENTO.semOla) return "erroPrograma";
  if (jogo.retrato?.tipo === "naoExiste") return "naoExiste";
  if (jogo.retrato === null) return "conectando";
  return jogo.estado === "reconectando" ? "reconectando" : "aberta";
}

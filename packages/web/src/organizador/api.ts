/** O cliente da API dos jogos: o JWT no cabeçalho, uma renovação no 401 e os erros em um tipo. */

import { urlDoServidor } from "../conexao/useJogo.ts";
import { PRAZO_API_MS, PRAZO_JWT_MS } from "./constantesSessao.ts";
import type { Sessao } from "./sessao.ts";

export type JogoDaLista = {
  codigo: string;
  nome: string;
  encerrado: boolean;
  rodadas: number;
  criadoEm: number;
};
export type ErroApi =
  | "bancoIndisponivel"
  | "semCodigo"
  | "limite"
  | "confirmacao"
  | "semSessao"
  /** O pedido não chegou ou não voltou: sem rede, ou sem resposta em `PRAZO_API_MS`. */
  | "rede"
  | "outro";
export type RespostaApi<T> = { ok: true; valor: T } | { ok: false; erro: ErroApi };
export type ApiJogos = {
  listar(): Promise<RespostaApi<JogoDaLista[]>>;
  criar(): Promise<RespostaApi<{ codigo: string; nome: string }>>;
  /** 204 e 404 (já apagado) → ok. */
  apagar(codigo: string, confirmacao: string): Promise<RespostaApi<null>>;
  linkTelao(codigo: string): Promise<RespostaApi<LinksTelao>>;
  trocarLinkTelao(codigo: string): Promise<RespostaApi<LinksTelao>>;
};

type Pedido = { metodo: "GET" | "POST" | "DELETE"; caminho: string; corpo?: unknown };

const falha = (erro: ErroApi) => ({ ok: false, erro }) as const;

/** O que o servidor respondeu, já com o corpo lido dentro do prazo. */
type Recebido = { status: number; corpo: unknown };

/** O `fetch` rejeitou ou o prazo passou. Sem o erro original: ele não sai daqui. */
class FalhaDeRede extends Error {}

/** O corpo em JSON, ou `null` quando vem vazio ou quebrado (um 204, a página de erro de um proxy). */
async function lerJson(resposta: Response): Promise<unknown> {
  try {
    return await resposta.json();
  } catch {
    return null;
  }
}

const campo = (corpo: unknown, nome: string): unknown =>
  typeof corpo === "object" && corpo !== null
    ? (corpo as Record<string, unknown>)[nome]
    : undefined;

/** Pelo `erro` do corpo, não só pelo status. */
function erroDaResposta(status: number, corpo: unknown): ErroApi {
  const erro = campo(corpo, "erro");
  if (erro === "bancoIndisponivel" || erro === "semCodigo" || erro === "confirmacao") return erro;
  return status === 429 ? "limite" : "outro";
}

const lerLista = (corpo: unknown): RespostaApi<JogoDaLista[]> =>
  Array.isArray(corpo) ? { ok: true, valor: corpo as JogoDaLista[] } : falha("outro");

/** Sem o `linkTelao`: a mesa lê o link com `linkTelao` (D-80). */
function lerCriado(corpo: unknown): RespostaApi<{ codigo: string; nome: string }> {
  const codigo = campo(corpo, "codigo");
  const nome = campo(corpo, "nome");
  if (typeof codigo !== "string" || typeof nome !== "string") return falha("outro");
  return { ok: true, valor: { codigo, nome } };
}

/** O link do telão e o dos celulares, os dois montados pelo servidor com o `URL_WEB` (T9). */
export type LinksTelao = { link: string; linkJogadores: string };

function lerLink(corpo: unknown): RespostaApi<LinksTelao> {
  const link = campo(corpo, "link");
  const linkJogadores = campo(corpo, "linkJogadores");
  return typeof link === "string" && typeof linkJogadores === "string"
    ? { ok: true, valor: { link, linkJogadores } }
    : falha("outro");
}

export function criarApiJogos(p: {
  sessao: Pick<Sessao, "jwt" | "renovar" | "sair" | "estado">;
  urlServidor?: string;
  fetch?: typeof fetch;
}): ApiJogos {
  const { sessao } = p;
  const base = p.urlServidor ?? urlDoServidor();
  const buscar: typeof fetch = p.fetch ?? ((entrada, init) => fetch(entrada, init));

  async function enviar(pedido: Pedido, jwt: string): Promise<Recebido> {
    const cabecalhos: Record<string, string> = { Authorization: `Bearer ${jwt}` };
    const init: RequestInit = { method: pedido.metodo, headers: cabecalhos };
    if (pedido.corpo !== undefined) {
      cabecalhos["Content-Type"] = "application/json";
      init.body = JSON.stringify(pedido.corpo);
    }
    // `setTimeout` e não `AbortSignal.timeout`: o relógio falso dos testes precisa alcançá-lo.
    const controle = new AbortController();
    const relogio = setTimeout(() => controle.abort(), PRAZO_API_MS);
    init.signal = controle.signal;
    try {
      const resposta = await buscar(`${base}/api${pedido.caminho}`, init);
      const corpo = await lerJson(resposta);
      // O prazo vale também para o corpo: cabeçalho sem corpo é pedido sem resposta.
      if (controle.signal.aborted) throw new FalhaDeRede();
      return { status: resposta.status, corpo };
    } catch {
      throw new FalhaDeRede();
    } finally {
      clearTimeout(relogio);
    }
  }

  /** Sem token: só é `semSessao` se a sessão caiu mesmo; de pé, foi o Auth ou a rede. */
  const semToken = () => falha(sessao.estado().tipo === "com" ? "outro" : "semSessao");

  /** A resposta do servidor depois da renovação do 401, se preciso, ou a falha já pronta. */
  async function autenticado(pedido: Pedido): Promise<Recebido | ReturnType<typeof falha>> {
    // Com prazo: sem ele o `jwt()` espera o auth-js o quanto for, e a tela fica carregando.
    const jwt = await sessao.jwt(PRAZO_JWT_MS);
    if (jwt === null) return semToken();
    const primeira = await enviar(pedido, jwt);
    if (primeira.status !== 401) return primeira;
    const novo = await sessao.renovar();
    if (novo === null) return semToken();
    const segunda = await enviar(pedido, novo);
    if (segunda.status !== 401) return segunda;
    await sessao.sair();
    return falha("semSessao");
  }

  async function pedir<T>(
    pedido: Pedido,
    ler: (corpo: unknown, status: number) => RespostaApi<T>,
  ): Promise<RespostaApi<T>> {
    try {
      const resposta = await autenticado(pedido);
      if ("ok" in resposta) return resposta;
      return ler(resposta.corpo, resposta.status);
    } catch (erro) {
      // Rede, `jwt()` no prazo: o erro em si não sai daqui, para nada do pedido aparecer na tela.
      return falha(erro instanceof FalhaDeRede ? "rede" : "outro");
    }
  }

  /** `ler` só vê o corpo de uma resposta 2xx. */
  const seDeuCerto =
    <T>(ler: (corpo: unknown) => RespostaApi<T>) =>
    (corpo: unknown, status: number): RespostaApi<T> =>
      status >= 200 && status < 300 ? ler(corpo) : falha(erroDaResposta(status, corpo));

  const doJogo = (codigo: string) => `/jogos/${encodeURIComponent(codigo)}`;

  return {
    listar: () => pedir({ metodo: "GET", caminho: "/jogos" }, seDeuCerto(lerLista)),
    criar: () => pedir({ metodo: "POST", caminho: "/jogos" }, seDeuCerto(lerCriado)),
    apagar: (codigo, confirmacao) =>
      pedir(
        { metodo: "DELETE", caminho: doJogo(codigo), corpo: { confirmacao } },
        (corpo, status) =>
          status === 204 || status === 404
            ? { ok: true, valor: null }
            : falha(erroDaResposta(status, corpo)),
      ),
    linkTelao: (codigo) =>
      pedir({ metodo: "GET", caminho: `${doJogo(codigo)}/telao` }, seDeuCerto(lerLink)),
    trocarLinkTelao: (codigo) =>
      pedir({ metodo: "POST", caminho: `${doJogo(codigo)}/telao` }, seDeuCerto(lerLink)),
  };
}

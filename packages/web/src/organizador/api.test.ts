import { afterEach, describe, expect, it, vi } from "vitest";
import { type ApiJogos, criarApiJogos, type JogoDaLista } from "./api.ts";
import { PRAZO_API_MS, PRAZO_JWT_MS } from "./constantesSessao.ts";
import type { EstadoSessao, Sessao } from "./sessao.ts";
import { NOME_MUDOU, textoDoErroApi } from "./textos.ts";

const BASE = "http://servidor.teste";
const JWT = "jwt-secreto-do-organizador";
const NOVO = "jwt-renovado";
const COM: EstadoSessao = { tipo: "com", email: "org@exemplo.com" };

type Chamada = { url: string; metodo: string; cabecalhos: Headers; corpo: string | undefined };
type Resposta = { status: number; corpo?: unknown } | "rede";

/** Um `fetch` que registra as chamadas e devolve as respostas na ordem. */
function servidorFalso(...respostas: Resposta[]) {
  const chamadas: Chamada[] = [];
  const buscar: typeof fetch = async (entrada, init) => {
    chamadas.push({
      url: String(entrada),
      metodo: init?.method ?? "GET",
      cabecalhos: new Headers(init?.headers),
      corpo: typeof init?.body === "string" ? init.body : undefined,
    });
    const r = respostas.shift() ?? "rede";
    if (r === "rede") throw new TypeError("Failed to fetch");
    const corpo = r.corpo === undefined ? null : JSON.stringify(r.corpo);
    return new Response(corpo, { status: r.status });
  };
  return { chamadas, buscar };
}

function sessaoFalsa(p: { estado?: EstadoSessao } = {}) {
  return {
    jwt: vi.fn<Sessao["jwt"]>(async () => JWT),
    renovar: vi.fn<Sessao["renovar"]>(async () => NOVO),
    sair: vi.fn<Sessao["sair"]>(async () => {}),
    estado: vi.fn<Sessao["estado"]>(() => p.estado ?? COM),
  };
}

function montar(respostas: Resposta[], sessao = sessaoFalsa()) {
  const servidor = servidorFalso(...respostas);
  const api = criarApiJogos({ sessao, urlServidor: BASE, fetch: servidor.buscar });
  return { api, sessao, chamadas: servidor.chamadas };
}

const jogo = (codigo: string, criadoEm: number): JogoDaLista => ({
  codigo,
  nome: `Jogo ${codigo}`,
  encerrado: false,
  rodadas: 0,
  criadoEm,
});

const naoAutenticado: Resposta = { status: 401, corpo: { erro: "naoAutenticado" } };

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("criarApiJogos", () => {
  it("linkTelao e trocarLinkTelao devolvem link e linkJogadores", async () => {
    const corpo = { link: "http://web.teste/t/K7M4Q#s", linkJogadores: "http://web.teste/K7M4Q" };
    const { api } = montar([
      { status: 200, corpo },
      { status: 200, corpo },
    ]);
    expect(await api.linkTelao("K7M4Q")).toEqual({ ok: true, valor: corpo });
    expect(await api.trocarLinkTelao("K7M4Q")).toEqual({ ok: true, valor: corpo });
  });

  it("resposta sem linkJogadores é erro outro", async () => {
    const { api } = montar([{ status: 200, corpo: { link: "http://web.teste/t/K7M4Q#s" } }]);
    expect(await api.linkTelao("K7M4Q")).toEqual({ ok: false, erro: "outro" });
  });

  it("o JWT vai no cabeçalho Authorization e nunca na URL", async () => {
    const link = "http://web.teste/t/K7M4Q#segredo";
    const { api, chamadas } = montar([
      { status: 200, corpo: [] },
      { status: 201, corpo: { codigo: "K7M4Q", nome: "Ceia", linkTelao: link } },
      { status: 204 },
      { status: 200, corpo: { link, linkJogadores: "http://web.teste/K7M4Q" } },
      { status: 200, corpo: { link, linkJogadores: "http://web.teste/K7M4Q" } },
    ]);
    await api.listar();
    expect(await api.criar()).toEqual({ ok: true, valor: { codigo: "K7M4Q", nome: "Ceia" } });
    await api.apagar("K7M4Q", "Ceia");
    const links = { link, linkJogadores: "http://web.teste/K7M4Q" };
    expect(await api.linkTelao("K7M4Q")).toEqual({ ok: true, valor: links });
    expect(await api.trocarLinkTelao("K7M4Q")).toEqual({ ok: true, valor: links });

    expect(chamadas.map((c) => [c.metodo, c.url])).toEqual([
      ["GET", `${BASE}/api/jogos`],
      ["POST", `${BASE}/api/jogos`],
      ["DELETE", `${BASE}/api/jogos/K7M4Q`],
      ["GET", `${BASE}/api/jogos/K7M4Q/telao`],
      ["POST", `${BASE}/api/jogos/K7M4Q/telao`],
    ]);
    for (const c of chamadas) {
      expect(c.cabecalhos.get("authorization")).toBe(`Bearer ${JWT}`);
      expect(c.url).not.toContain(JWT);
    }
  });

  it("sem urlServidor e sem fetch usa a origem da página e o fetch global", async () => {
    const servidor = servidorFalso({ status: 200, corpo: [] });
    vi.stubGlobal("fetch", servidor.buscar);
    await criarApiJogos({ sessao: sessaoFalsa() }).listar();
    expect(servidor.chamadas[0]?.url).toBe(`${window.location.origin}/api/jogos`);
  });

  it("listar devolve a lista na ordem da API", async () => {
    const lista = [jogo("BBBBB", 2000), jogo("AAAAA", 1000), jogo("CCCCC", 3000)];
    const { api } = montar([{ status: 200, corpo: lista }]);
    expect(await api.listar()).toEqual({ ok: true, valor: lista });
  });

  it("401 renova uma vez e refaz", async () => {
    const { api, sessao, chamadas } = montar([naoAutenticado, { status: 200, corpo: [] }]);
    expect(await api.listar()).toEqual({ ok: true, valor: [] });
    expect(chamadas).toHaveLength(2);
    expect(chamadas[1]?.cabecalhos.get("authorization")).toBe(`Bearer ${NOVO}`);
    expect(sessao.renovar).toHaveBeenCalledTimes(1);
    expect(sessao.sair).not.toHaveBeenCalled();
  });

  it("401 de novo sai e devolve semSessao", async () => {
    const { api, sessao, chamadas } = montar([naoAutenticado, naoAutenticado]);
    expect(await api.listar()).toEqual({ ok: false, erro: "semSessao" });
    expect(chamadas).toHaveLength(2);
    expect(sessao.renovar).toHaveBeenCalledTimes(1);
    expect(sessao.sair).toHaveBeenCalledTimes(1);
  });

  it("401 com renovar sem rede não sai e devolve outro", async () => {
    const sessao = sessaoFalsa();
    sessao.renovar.mockResolvedValue(null);
    const { api, chamadas } = montar([naoAutenticado], sessao);
    expect(await api.listar()).toEqual({ ok: false, erro: "outro" });
    expect(chamadas).toHaveLength(1);
    expect(sessao.sair).not.toHaveBeenCalled();
  });

  it("401 com renovar por credencial é semSessao", async () => {
    const sessao = sessaoFalsa({ estado: { tipo: "sem" } });
    sessao.renovar.mockResolvedValue(null);
    const { api, chamadas } = montar([naoAutenticado], sessao);
    expect(await api.listar()).toEqual({ ok: false, erro: "semSessao" });
    expect(chamadas).toHaveLength(1);
  });

  it("jwt nulo é semSessao sem chamar o servidor", async () => {
    const sessao = sessaoFalsa({ estado: { tipo: "sem" } });
    sessao.jwt.mockResolvedValue(null);
    const { api, chamadas } = montar([], sessao);
    expect(await api.listar()).toEqual({ ok: false, erro: "semSessao" });
    expect(chamadas).toHaveLength(0);
  });

  it("jwt nulo com a sessão ainda de pé é outro, para a tela não ficar carregando", async () => {
    const sessao = sessaoFalsa();
    sessao.jwt.mockResolvedValue(null);
    const { api, chamadas } = montar([], sessao);
    expect(await api.listar()).toEqual({ ok: false, erro: "outro" });
    expect(chamadas).toHaveLength(0);
    expect(sessao.sair).not.toHaveBeenCalled();
  });

  it("jwt com prazo estourado é outro sem chamar o servidor", async () => {
    const sessao = sessaoFalsa();
    sessao.jwt.mockRejectedValue(new Error("prazo"));
    const { api, chamadas } = montar([], sessao);
    expect(await api.listar()).toEqual({ ok: false, erro: "outro" });
    expect(chamadas).toHaveLength(0);
    expect(sessao.jwt).toHaveBeenCalledWith(PRAZO_JWT_MS);
    expect(sessao.sair).not.toHaveBeenCalled();
  });

  it.each([
    [503, "bancoIndisponivel"],
    [503, "semCodigo"],
    [429, "limite"],
  ] as const)(
    "503 bancoIndisponivel, 503 semCodigo e 429 viram os erros certos (%i %s)",
    async (status, erro) => {
      const { api } = montar([{ status, corpo: { erro } }]);
      expect(await api.criar()).toEqual({ ok: false, erro });
    },
  );

  it("429 sem corpo de erro (um proxy no caminho) também é limite", async () => {
    const { api } = montar([{ status: 429 }]);
    expect(await api.listar()).toEqual({ ok: false, erro: "limite" });
  });

  it("textoDoErroApi tem os textos da spec", () => {
    expect(textoDoErroApi("bancoIndisponivel")).toBe(
      "O banco está em pausa. Reative o projeto no Supabase e tente de novo.",
    );
    expect(textoDoErroApi("semCodigo")).toBe("Não deu para criar o jogo agora. Tenta de novo.");
    expect(textoDoErroApi("limite")).toBe("Muitos pedidos seguidos. Espera um pouco.");
    expect(textoDoErroApi("outro")).toBe("Algo deu errado. Tenta de novo.");
    expect(textoDoErroApi("rede")).toBe("Algo deu errado. Tenta de novo.");
    expect(NOME_MUDOU).toBe("O nome desse jogo mudou. Confira e tente de novo.");
  });

  it("apagar manda a confirmação no corpo e 404 é ok", async () => {
    const { api, chamadas } = montar([{ status: 404, corpo: { erro: "naoExiste" } }]);
    expect(await api.apagar("K7M4Q", "Ceia de Natal")).toEqual({ ok: true, valor: null });
    expect(chamadas[0]?.cabecalhos.get("content-type")).toBe("application/json");
    expect(JSON.parse(chamadas[0]?.corpo ?? "null")).toEqual({ confirmacao: "Ceia de Natal" });
  });

  it("apagar com 422 confirmacao é confirmacao", async () => {
    const { api } = montar([{ status: 422, corpo: { erro: "confirmacao" } }]);
    expect(await api.apagar("K7M4Q", "x")).toEqual({ ok: false, erro: "confirmacao" });
  });

  it.each<[string, (api: ApiJogos) => Promise<unknown>]>([
    ["listar", (api) => api.listar()],
    ["criar", (api) => api.criar()],
    ["linkTelao", (api) => api.linkTelao("K7M4Q")],
  ])("%s com resposta de sucesso fora do formato é outro", async (_nome, pedir) => {
    const { api } = montar([{ status: 200, corpo: { qualquer: "coisa" } }]);
    expect(await pedir(api)).toEqual({ ok: false, erro: "outro" });
  });

  it("nada de JWT em erro", async () => {
    const { api } = montar(["rede"]);
    const resultado = await api.listar();
    expect(resultado).toEqual({ ok: false, erro: "rede" });
    expect(JSON.stringify(resultado)).not.toContain(JWT);
  });
});

/** Um `fetch` que só termina quando o `signal` do pedido é abortado. */
const semResposta: typeof fetch = (_entrada, init) =>
  new Promise<Response>((_resolver, rejeitar) => {
    init?.signal?.addEventListener("abort", () =>
      rejeitar(new DOMException("abortado", "AbortError")),
    );
  });

/** O resultado do pedido, ou `"pendente"`, lido depois de avançar o relógio falso. */
function acompanhar(pedido: Promise<unknown>) {
  const estado: { resultado: unknown } = { resultado: "pendente" };
  void pedido.then((r) => {
    estado.resultado = r;
  });
  return estado;
}

describe("prazos da API", () => {
  it("fetch que rejeita vira rede", async () => {
    const { api, sessao } = montar(["rede"]);
    expect(await api.criar()).toEqual({ ok: false, erro: "rede" });
    expect(sessao.sair).not.toHaveBeenCalled();
  });

  it("fetch que rejeita depois do 401 também vira rede", async () => {
    const { api } = montar([naoAutenticado, "rede"]);
    expect(await api.listar()).toEqual({ ok: false, erro: "rede" });
  });

  it("fetch sem resposta em 10 s vira rede", async () => {
    vi.useFakeTimers();
    expect(PRAZO_API_MS).toBe(10_000);
    const api = criarApiJogos({ sessao: sessaoFalsa(), urlServidor: BASE, fetch: semResposta });
    const pedido = acompanhar(api.listar());
    await vi.advanceTimersByTimeAsync(PRAZO_API_MS - 1);
    expect(pedido.resultado).toBe("pendente");
    await vi.advanceTimersByTimeAsync(1);
    expect(pedido.resultado).toEqual({ ok: false, erro: "rede" });
  });

  it("corpo que não chega em 10 s também vira rede", async () => {
    vi.useFakeTimers();
    const semCorpo: typeof fetch = async (_entrada, init) => {
      const corpo = new ReadableStream({
        start(controle) {
          init?.signal?.addEventListener("abort", () => controle.error(new Error("abortado")));
        },
      });
      return new Response(corpo, { status: 200 });
    };
    const api = criarApiJogos({ sessao: sessaoFalsa(), urlServidor: BASE, fetch: semCorpo });
    const pedido = acompanhar(api.listar());
    await vi.advanceTimersByTimeAsync(PRAZO_API_MS);
    expect(pedido.resultado).toEqual({ ok: false, erro: "rede" });
  });

  it("cada pedido leva um signal com prazo", async () => {
    vi.useFakeTimers();
    const sinais: (AbortSignal | null | undefined)[] = [];
    const servidor = servidorFalso(naoAutenticado, ...Array<Resposta>(5).fill({ status: 204 }));
    const api = criarApiJogos({
      sessao: sessaoFalsa(),
      urlServidor: BASE,
      fetch: (entrada, init) => {
        sinais.push(init?.signal);
        return servidor.buscar(entrada, init);
      },
    });
    await api.listar();
    await api.criar();
    await api.apagar("K7M4Q", "Ceia");
    await api.linkTelao("K7M4Q");
    await api.trocarLinkTelao("K7M4Q");
    expect(sinais).toHaveLength(6);
    expect(new Set(sinais).size).toBe(6);
    for (const sinal of sinais) expect(sinal).toBeInstanceOf(AbortSignal);
    // o relógio de cada pedido é limpo no fim
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(PRAZO_API_MS);
    expect(sinais.some((s) => s?.aborted)).toBe(false);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __trocarArmazenamento, armazenamentoSeguro } from "../aparelho/armazenamento.ts";
import { type Armazenamento, CHAVE_SESSAO, criarSessao, type Sessao } from "./sessao.ts";

const URL_BASE = "https://exemplo.supabase.co";
const CHAVE = "chave-anonima-de-teste";
const EMAIL = "org@exemplo.com";

class Memoria implements Armazenamento {
  readonly dados = new Map<string, string>();
  getItem(chave: string): string | null {
    return this.dados.get(chave) ?? null;
  }
  setItem(chave: string, valor: string): void {
    this.dados.set(chave, valor);
  }
  removeItem(chave: string): void {
    this.dados.delete(chave);
  }
}

function base64url(texto: string): string {
  return btoa(texto).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Um JWT com cara de JWT (o auth-js não confere a assinatura do access_token). */
function jwtFalso(nome: string, expSeg: number): string {
  const cabecalho = base64url(JSON.stringify({ alg: "ES256", typ: "JWT" }));
  const corpo = base64url(JSON.stringify({ sub: "u-1", email: EMAIL, exp: expSeg, nome }));
  return `${cabecalho}.${corpo}.assinatura-${nome}`;
}

const agoraSeg = () => Math.floor(Date.now() / 1000);

function corpoSessao(nome: string, expiraEmSeg = 3600) {
  const expires_at = agoraSeg() + expiraEmSeg;
  return {
    access_token: jwtFalso(nome, expires_at),
    refresh_token: `refresh-${nome}`,
    token_type: "bearer",
    expires_in: expiraEmSeg,
    expires_at,
    user: { id: "u-1", aud: "authenticated", email: EMAIL, app_metadata: {}, user_metadata: {} },
  };
}

function json(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

type Rota = "senha" | "refresh" | "logout";
type Responder = () => Response | Promise<Response>;

function criarFetch(rotas: Partial<Record<Rota, Responder>>) {
  const urls: string[] = [];
  const falso = vi.fn(async (entrada: RequestInfo | URL, _init?: RequestInit) => {
    const url = entrada instanceof Request ? entrada.url : String(entrada);
    urls.push(url);
    const rota: Rota | null = url.includes("/auth/v1/token?grant_type=password")
      ? "senha"
      : url.includes("/auth/v1/token?grant_type=refresh_token")
        ? "refresh"
        : url.includes("/auth/v1/logout")
          ? "logout"
          : null;
    const responder = rota === null ? undefined : rotas[rota];
    if (responder === undefined) throw new TypeError(`rota inesperada: ${url}`);
    return responder();
  });
  return { fetch: falso as unknown as typeof fetch, chamadas: falso, urls };
}

const nunca = () => new Promise<Response>(() => {});
const semRede = () => Promise.reject(new TypeError("Failed to fetch"));

function guardar(armazenamento: Memoria, corpo: ReturnType<typeof corpoSessao>) {
  armazenamento.setItem(CHAVE_SESSAO, JSON.stringify(corpo));
}

/** Espera o primeiro `getSession()` sair do `carregando`. */
async function pronta(sessao: Sessao) {
  await vi.waitFor(() => expect(sessao.estado().tipo).not.toBe("carregando"));
}

let armazenamento: Memoria;

beforeEach(() => {
  localStorage.clear();
  armazenamento = new Memoria();
  // Sem canal entre abas: os clientes de um teste não falam com os de outro.
  vi.stubGlobal("BroadcastChannel", undefined);
  const avisoOriginal = console.warn;
  vi.spyOn(console, "warn").mockImplementation((...args: unknown[]) => {
    if (String(args[0]).includes("Multiple GoTrueClient instances")) return;
    avisoOriginal(...args);
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function nova(
  f: ReturnType<typeof criarFetch>,
  chave: { publica: string | undefined } = { publica: CHAVE },
) {
  return criarSessao({ url: URL_BASE, chavePublica: chave.publica, armazenamento, fetch: f.fetch });
}

describe("criarSessao", () => {
  it("estado começa carregando e vira sem sem sessão guardada, avisando quem assina", async () => {
    const f = criarFetch({});
    const sessao = nova(f);
    expect(sessao.estado()).toEqual({ tipo: "carregando" });
    const ouvinte = vi.fn();
    sessao.assinar(ouvinte);
    await pronta(sessao);
    expect(sessao.estado()).toEqual({ tipo: "sem" });
    expect(ouvinte).toHaveBeenCalled();
  });

  it("com sessão guardada o estado vira com", async () => {
    guardar(armazenamento, corpoSessao("a"));
    const sessao = nova(criarFetch({}));
    await pronta(sessao);
    expect(sessao.estado()).toEqual({ tipo: "com", email: EMAIL });
  });

  it("CEN-01 · entrar com sucesso guarda a sessão e o estado vira com", async () => {
    const f = criarFetch({ senha: () => json(200, corpoSessao("a")) });
    const sessao = nova(f);
    await pronta(sessao);
    expect(await sessao.entrar(EMAIL, "senha-certa")).toBe("ok");
    expect(armazenamento.getItem("bdv:sessao")).not.toBeNull();
    expect(sessao.estado()).toEqual({ tipo: "com", email: EMAIL });
    expect(f.urls[0]).toBe(`${URL_BASE}/auth/v1/token?grant_type=password`);
  });

  it("senha errada é credenciais", async () => {
    const f = criarFetch({
      senha: () =>
        json(400, {
          error: "invalid_grant",
          error_description: "Invalid login credentials",
          code: "invalid_credentials",
        }),
    });
    const sessao = nova(f);
    expect(await sessao.entrar(EMAIL, "errada")).toBe("credenciais");
    expect(sessao.estado()).not.toEqual(expect.objectContaining({ tipo: "com" }));
  });

  it("429 é limite", async () => {
    const f = criarFetch({ senha: () => json(429, { code: "over_request_rate_limit", msg: "x" }) });
    expect(await nova(f).entrar(EMAIL, "s")).toBe("limite");
  });

  it("Auth fora do ar é indisponivel", async () => {
    expect(await nova(criarFetch({ senha: semRede })).entrar(EMAIL, "s")).toBe("indisponivel");
    const fora = criarFetch({ senha: () => json(503, { msg: "fora" }) });
    expect(await nova(fora).entrar(EMAIL, "s")).toBe("indisponivel");
  });

  it("sem chave pública é indisponivel e não chama o fetch", async () => {
    const f = criarFetch({ senha: () => json(200, corpoSessao("a")) });
    const sessao = nova(f, { publica: undefined });
    expect(sessao.estado()).toEqual({ tipo: "sem" });
    expect(await sessao.entrar(EMAIL, "s")).toBe("indisponivel");
    expect(await sessao.jwt()).toBeNull();
    expect(await sessao.renovar()).toBeNull();
    await sessao.sair();
    expect(f.chamadas).not.toHaveBeenCalled();
  });

  it("jwt devolve o access_token e null sem sessão", async () => {
    const semNada = nova(criarFetch({}));
    expect(await semNada.jwt()).toBeNull();

    const corpo = corpoSessao("a");
    guardar(armazenamento, corpo);
    expect(await nova(criarFetch({})).jwt()).toBe(corpo.access_token);
  });

  it("jwt renova perto do vencimento", async () => {
    guardar(armazenamento, corpoSessao("velho", 10));
    const novo = corpoSessao("novo");
    const f = criarFetch({ refresh: () => json(200, novo) });
    const sessao = nova(f);
    expect(await sessao.jwt()).toBe(novo.access_token);
    expect(f.urls.some((u) => u.includes("grant_type=refresh_token"))).toBe(true);
  });

  it("jwt respeita o prazo", async () => {
    vi.useFakeTimers();
    guardar(armazenamento, corpoSessao("velho", 10));
    const sessao = nova(criarFetch({ refresh: nunca }));
    let resultado = "pendente";
    sessao.jwt(3000).then(
      () => {
        resultado = "resolveu";
      },
      (e: unknown) => {
        resultado = e instanceof Error ? e.message : "outro";
      },
    );
    await vi.advanceTimersByTimeAsync(2999);
    expect(resultado).toBe("pendente");
    await vi.advanceTimersByTimeAsync(1);
    expect(resultado).toBe("prazo");
  });

  it("jwt espera um renovar em curso", async () => {
    guardar(armazenamento, corpoSessao("velho"));
    const novo = corpoSessao("novo");
    let soltar: (r: Response) => void = () => {};
    const f = criarFetch({
      refresh: () =>
        new Promise<Response>((resolver) => {
          soltar = resolver;
        }),
    });
    const sessao = nova(f);
    await pronta(sessao);
    const renovado = sessao.renovar();
    const lido = sessao.jwt();
    await vi.waitFor(() => expect(f.chamadas).toHaveBeenCalled());
    soltar(json(200, novo));
    expect(await renovado).toBe(novo.access_token);
    expect(await lido).toBe(novo.access_token);
  });

  it("renovar força a renovação", async () => {
    guardar(armazenamento, corpoSessao("velho"));
    const novo = corpoSessao("novo");
    const f = criarFetch({ refresh: () => json(200, novo) });
    const sessao = nova(f);
    await pronta(sessao);
    const [um, dois] = await Promise.all([sessao.renovar(), sessao.renovar()]);
    expect(um).toBe(novo.access_token);
    expect(dois).toBe(novo.access_token);
    expect(f.urls.filter((u) => u.includes("grant_type=refresh_token"))).toHaveLength(1);
    expect(await sessao.jwt()).toBe(novo.access_token);
  });

  it("renovar com erro de credencial sai", async () => {
    guardar(armazenamento, corpoSessao("velho"));
    const f = criarFetch({
      refresh: () =>
        json(400, { code: "refresh_token_not_found", msg: "Invalid Refresh Token: Not Found" }),
      logout: () => new Response(null, { status: 204 }),
    });
    const sessao = nova(f);
    await pronta(sessao);
    expect(await sessao.renovar()).toBeNull();
    expect(sessao.estado()).toEqual({ tipo: "sem" });
    expect(armazenamento.getItem(CHAVE_SESSAO)).toBeNull();
  });

  it("renovar sem rede não sai", async () => {
    vi.useFakeTimers();
    guardar(armazenamento, corpoSessao("velho"));
    const sessao = nova(criarFetch({ refresh: semRede }));
    await vi.advanceTimersByTimeAsync(0);
    expect(sessao.estado().tipo).toBe("com");
    const renovado = sessao.renovar();
    await vi.advanceTimersByTimeAsync(31_000);
    expect(await renovado).toBeNull();
    expect(sessao.estado()).toEqual({ tipo: "com", email: EMAIL });
    expect(armazenamento.getItem(CHAVE_SESSAO)).not.toBeNull();
  });

  it("renovar sem resposta em 10 s devolve null sem sair", async () => {
    vi.useFakeTimers();
    guardar(armazenamento, corpoSessao("velho"));
    const sessao = nova(criarFetch({ refresh: nunca }));
    await vi.advanceTimersByTimeAsync(0);
    expect(sessao.estado().tipo).toBe("com");
    let resultado: string | null = "pendente";
    void sessao.renovar().then((r) => {
      resultado = r;
    });
    await vi.advanceTimersByTimeAsync(9999);
    expect(resultado).toBe("pendente");
    await vi.advanceTimersByTimeAsync(1);
    expect(resultado).toBeNull();
    expect(sessao.estado()).toEqual({ tipo: "com", email: EMAIL });
    expect(armazenamento.getItem(CHAVE_SESSAO)).not.toBeNull();
  });

  it("sair chama logout com scope=local", async () => {
    guardar(armazenamento, corpoSessao("a"));
    const f = criarFetch({ logout: () => new Response(null, { status: 204 }) });
    const sessao = nova(f);
    await pronta(sessao);
    const saida = sessao.sair();
    expect(sessao.estado()).toEqual({ tipo: "sem" });
    await saida;
    const logout = f.urls.filter((u) => u.includes("/auth/v1/logout"));
    expect(logout).toHaveLength(1);
    expect(logout[0]).toContain("scope=local");
    expect(f.urls.some((u) => u.includes("scope=global"))).toBe(false);
    expect(armazenamento.getItem(CHAVE_SESSAO)).toBeNull();
  });

  it("sair limpa mesmo com o Auth fora", async () => {
    guardar(armazenamento, corpoSessao("a"));
    armazenamento.setItem(`${CHAVE_SESSAO}-user`, "{}");
    armazenamento.setItem(`${CHAVE_SESSAO}-code-verifier`, "x");
    armazenamento.setItem("outra", "fica");
    const sessao = nova(criarFetch({ logout: semRede }));
    await pronta(sessao);
    await sessao.sair();
    expect(armazenamento.getItem(CHAVE_SESSAO)).toBeNull();
    expect(armazenamento.getItem(`${CHAVE_SESSAO}-user`)).toBeNull();
    expect(armazenamento.getItem(`${CHAVE_SESSAO}-code-verifier`)).toBeNull();
    expect(armazenamento.getItem("outra")).toBe("fica");
    expect(sessao.estado()).toEqual({ tipo: "sem" });
  });

  it("sair não espera mais de 3 s pelo Auth", async () => {
    vi.useFakeTimers();
    guardar(armazenamento, corpoSessao("a"));
    const sessao = nova(criarFetch({ logout: nunca }));
    await vi.advanceTimersByTimeAsync(0);
    let saiu = false;
    void sessao.sair().then(() => {
      saiu = true;
    });
    await vi.advanceTimersByTimeAsync(3000);
    expect(saiu).toBe(true);
    expect(armazenamento.getItem(CHAVE_SESSAO)).toBeNull();
    expect(sessao.estado()).toEqual({ tipo: "sem" });
  });

  it("nenhuma mensagem de erro leva o token", async () => {
    const corpo = corpoSessao("segredo");
    const segredos = [corpo.access_token, corpo.refresh_token];
    const logs: unknown[] = [];
    vi.spyOn(console, "error").mockImplementation((...a: unknown[]) => void logs.push(a));
    vi.spyOn(console, "log").mockImplementation((...a: unknown[]) => void logs.push(a));

    const devolvidos: unknown[] = [];
    guardar(armazenamento, corpo);
    const recusa = criarFetch({
      senha: () => json(400, { code: "invalid_credentials", msg: "Invalid login credentials" }),
      refresh: () => json(400, { code: "refresh_token_not_found", msg: "Invalid Refresh Token" }),
      logout: semRede,
    });
    const sessao = nova(recusa);
    await pronta(sessao);
    devolvidos.push(await sessao.renovar());
    devolvidos.push(await sessao.entrar(EMAIL, "errada"));
    await sessao.sair();

    guardar(armazenamento, corpoSessao("segredo", 10));
    vi.useFakeTimers();
    const lenta = nova(criarFetch({ refresh: nunca }));
    const pedido = lenta.jwt(10);
    const capturado = pedido.catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(10);
    const erro = await capturado;
    expect(erro).toBeInstanceOf(Error);
    devolvidos.push(String(erro), (erro as Error).stack, (erro as Error).message);

    const tudo = JSON.stringify([devolvidos, logs.map(String)]);
    for (const segredo of segredos) expect(tudo).not.toContain(segredo);
  });
});

it("SAIR sem localStorage apaga as chaves bdv:sessao* da reserva", async () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("x", "QuotaExceededError");
  });
  __trocarArmazenamento(null);
  const reserva = armazenamentoSeguro();
  reserva.setItem(CHAVE_SESSAO, JSON.stringify(corpoSessao("a")));
  // um sufixo que só a listagem por `key()` acha
  reserva.setItem(`${CHAVE_SESSAO}-outro`, "x");
  reserva.setItem("outra", "fica");
  const f = criarFetch({ logout: () => new Response(null, { status: 204 }) });
  const sessao = criarSessao({
    url: URL_BASE,
    chavePublica: CHAVE,
    armazenamento: reserva,
    fetch: f.fetch,
  });
  await pronta(sessao);
  expect(sessao.estado()).toEqual({ tipo: "com", email: EMAIL });
  await sessao.sair();
  expect(reserva.getItem(CHAVE_SESSAO)).toBeNull();
  expect(reserva.getItem(`${CHAVE_SESSAO}-outro`)).toBeNull();
  expect(reserva.getItem("outra")).toBe("fica");
  __trocarArmazenamento(null);
});

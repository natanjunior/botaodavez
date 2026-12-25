import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { __trocarArmazenamento } from "../aparelho/armazenamento.ts";
import { CHAVE_SESSAO, PRAZO_JWT_MS } from "../organizador/constantesSessao.ts";
import type { Sessao } from "../organizador/sessao.ts";
import { trocarSessaoDaPagina } from "../organizador/sessaoDaPagina.ts";
import { jwtDoOrganizador, olaDaMesa, olaDoJogador, olaDoTelao } from "./ola.ts";

const TOKEN = "a".repeat(22);

/** Uma sessão de mentira: só o `jwt` importa aqui. */
function sessaoFalsa(jwt: () => Promise<string | null>): Sessao {
  return {
    entrar: async () => "ok",
    sair: async () => {},
    jwt,
    renovar: async () => null,
    estado: () => ({ tipo: "com", email: "o@x.com" }),
    assinar: () => () => {},
  };
}

/** Nunca acaba. */
function pendente<T>(): Promise<T> {
  return new Promise<T>(() => {});
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  trocarSessaoDaPagina(null);
  localStorage.clear();
});

test("ola do jogador sem jwt é síncrono e lê o token a cada chamada", () => {
  let token = "a".repeat(22);
  const ola = olaDoJogador({ token: () => token });
  expect(ola()).toEqual({ tipo: "ola", papel: "jogador", token: "a".repeat(22) });
  token = "b".repeat(22);
  const segundo = ola();
  expect(segundo).not.toBeInstanceOf(Promise);
  expect(segundo).toEqual({ tipo: "ola", papel: "jogador", token: "b".repeat(22) });
});

test("ola com jwt assíncrono leva o jwt", async () => {
  const ola = olaDoJogador({ token: () => TOKEN, jwt: () => Promise.resolve("x.y.z") });
  const pronto = ola();
  expect(pronto).toBeInstanceOf(Promise);
  expect(await pronto).toEqual({ tipo: "ola", papel: "jogador", token: TOKEN, jwt: "x.y.z" });

  const semJwt = olaDoJogador({ token: () => TOKEN, jwt: () => Promise.resolve(null) });
  expect(await semJwt()).toEqual({ tipo: "ola", papel: "jogador", token: TOKEN });
  const sincrono = olaDoJogador({ token: () => TOKEN, jwt: () => "j.w.t" });
  expect(sincrono()).toEqual({ tipo: "ola", papel: "jogador", token: TOKEN, jwt: "j.w.t" });
});

test("jwtDoOrganizador devolve null na hora sem a chave bdv:sessao", () => {
  expect(localStorage.getItem(CHAVE_SESSAO)).toBeNull();
  expect(jwtDoOrganizador()).toBeNull();
});

test("com a chave da sessão, jwtDoOrganizador devolve a Promise do JWT", async () => {
  localStorage.setItem(CHAVE_SESSAO, "{}");
  trocarSessaoDaPagina(sessaoFalsa(async () => "jwt-x"));
  const jwt = jwtDoOrganizador();
  expect(jwt).toBeInstanceOf(Promise);
  expect(await jwt).toBe("jwt-x");
  expect(await olaDoJogador({ token: () => TOKEN })()).toEqual({
    tipo: "ola",
    papel: "jogador",
    token: TOKEN,
    jwt: "jwt-x",
  });
});

test("celular logado: prazo estourado ou falha mandam o ola sem jwt", async () => {
  localStorage.setItem(CHAVE_SESSAO, "{}");

  // falha
  trocarSessaoDaPagina(sessaoFalsa(() => Promise.reject(new Error("rede"))));
  expect(await olaDoJogador({ token: () => TOKEN })()).toEqual({
    tipo: "ola",
    papel: "jogador",
    token: TOKEN,
  });

  // prazo estourado
  vi.useFakeTimers();
  trocarSessaoDaPagina(sessaoFalsa(() => pendente()));
  const ola = olaDoJogador({ token: () => TOKEN })();
  let pronto: unknown = null;
  void Promise.resolve(ola).then((o) => {
    pronto = o;
  });
  await vi.advanceTimersByTimeAsync(PRAZO_JWT_MS - 1);
  expect(pronto).toBeNull();
  await vi.advanceTimersByTimeAsync(1);
  expect(pronto).toEqual({ tipo: "ola", papel: "jogador", token: TOKEN });
});

test("olaDaMesa leva o jwt", async () => {
  const ola = olaDaMesa({ jwt: async () => "jwt-m" });
  expect(await ola()).toEqual({ tipo: "ola", papel: "organizador", jwt: "jwt-m" });
});

test("olaDaMesa rejeita com prazo estourado, falha ou jwt nulo", async () => {
  vi.useFakeTimers();
  const casos: Array<() => Promise<string | null>> = [
    () => pendente(),
    () => Promise.reject(new Error("rede")),
    async () => null,
  ];
  for (const jwt of casos) {
    const ola = olaDaMesa({ jwt })();
    let rejeitou: unknown = null;
    ola.then(
      () => {
        rejeitou = "resolveu";
      },
      (erro: unknown) => {
        rejeitou = erro;
      },
    );
    await vi.advanceTimersByTimeAsync(PRAZO_JWT_MS);
    expect(rejeitou).toBeInstanceOf(Error);
  }
});

test("olaDaMesa que falha na hora só rejeita depois de PRAZO_JWT_MS", async () => {
  vi.useFakeTimers();
  const ola = olaDaMesa({ jwt: () => Promise.reject(new Error("rede")) })();
  let estado = "pendente";
  ola.then(
    () => {
      estado = "resolveu";
    },
    () => {
      estado = "rejeitou";
    },
  );
  await vi.advanceTimersByTimeAsync(PRAZO_JWT_MS - 1);
  expect(estado).toBe("pendente");
  await vi.advanceTimersByTimeAsync(1);
  expect(estado).toBe("rejeitou");
});

test("olaDoTelao é síncrono e leva o segredo", () => {
  const ola = olaDoTelao("s".repeat(32));
  const pronto = ola();
  expect(pronto).not.toBeInstanceOf(Promise);
  expect(pronto).toEqual({ tipo: "ola", papel: "telao", segredo: "s".repeat(32) });
});

// Os dois casos abaixo trocam o módulo `sessaoDaPagina.ts` por um falso (Ruling 2): `vi.doMock`
// com módulos novos, e ficam no fim do arquivo para não misturar instâncias com os de cima.
const CAMINHO_SESSAO = "../organizador/sessaoDaPagina.ts";

test("sem sessão, o ola do jogador continua síncrono", async () => {
  let importado = 0;
  const espiao = vi.fn();
  vi.resetModules();
  vi.doMock(CAMINHO_SESSAO, () => {
    importado += 1;
    return { sessaoDaPagina: espiao };
  });
  try {
    const modulo = await import("./ola.ts");
    const ola = modulo.olaDoJogador({ token: () => TOKEN })();
    expect(ola).not.toBeInstanceOf(Promise);
    expect(ola).toEqual({ tipo: "ola", papel: "jogador", token: TOKEN });
    await Promise.resolve();
    expect(importado).toBe(0);
    expect(espiao).not.toHaveBeenCalled();
  } finally {
    vi.doUnmock(CAMINHO_SESSAO);
    vi.resetModules();
  }
});

test("import lento estoura o prazo e o ola sai sem jwt", async () => {
  vi.useFakeTimers();
  localStorage.setItem(CHAVE_SESSAO, "{}");
  vi.resetModules();
  vi.doMock(CAMINHO_SESSAO, async () => {
    await new Promise((resolver) => setTimeout(resolver, 10_000));
    return { sessaoDaPagina: () => sessaoFalsa(async () => "jwt-tarde") };
  });
  try {
    const modulo = await import("./ola.ts");
    const ola = modulo.olaDoJogador({ token: () => TOKEN })();
    expect(ola).toBeInstanceOf(Promise);
    let pronto: unknown = null;
    void Promise.resolve(ola).then((o) => {
      pronto = o;
    });
    await vi.advanceTimersByTimeAsync(PRAZO_JWT_MS);
    expect(pronto).toEqual({ tipo: "ola", papel: "jogador", token: TOKEN });
  } finally {
    vi.doUnmock(CAMINHO_SESSAO);
    vi.resetModules();
  }
});

test("jwtDoOrganizador sem localStorage devolve null na hora", () => {
  vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new DOMException("x", "SecurityError");
  });
  __trocarArmazenamento(null);
  try {
    expect(jwtDoOrganizador()).toBeNull();
  } finally {
    vi.restoreAllMocks();
    __trocarArmazenamento(null);
  }
});

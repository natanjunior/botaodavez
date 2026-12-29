import { describe, expect, it } from "vitest";
import { criarApi } from "./api.ts";
import type { VerificarJwt } from "./auth.ts";
import type { Cerebro } from "./cerebro/cerebro.ts";
import type { Dependencias } from "./cerebro/tipos.ts";
import type { Config } from "./config.ts";
import { criarLimites } from "./limite.ts";
import { criarLog } from "./log.ts";
import type { Repositorio } from "./persistencia/repositorio.ts";
import type { Salao } from "./salao.ts";

const DONO = "organizador-1";
const JWT = "jwt-do-dono-nao-pode-ir-para-o-log";
const MENSAGEM = "O cérebro de K7M4Q está desligado.";

const config: Config = {
  porta: 0,
  urlBanco: "postgres://nada",
  urlSupabase: "http://supabase.teste",
  origens: ["http://web.teste"],
  cabecalhoIp: null,
  saltosProxy: 1,
  urlWeb: "http://web.teste",
  prepararConsultas: true,
};

/** O `getConnInfo` do Node lê o IP daqui. */
const AMBIENTE_NODE = { incoming: { socket: { remoteAddress: "10.0.0.1" } } };

const verificarPadrao: VerificarJwt = async (jwt) =>
  jwt === JWT ? { ok: true, sub: DONO } : { ok: false, motivo: "invalido" };

function montar(
  obter: Salao["obter"],
  verificarJwt = verificarPadrao,
  repositorio: Partial<Repositorio> = {},
) {
  const linhas: string[] = [];
  const deps: Dependencias = {
    agora: Date.now,
    sorteio: () => 0.5,
    novoId: () => "id",
    agendar: () => () => {},
    log: criarLog((l) => linhas.push(l)),
  };
  const salao: Salao = {
    obter,
    aguardarFilas: async () => {},
    vivo: () => null,
    esquecer: () => {},
    trocarSegredo: () => {},
    parar: () => {},
    filasSoltas: () => 0,
  };
  const api = criarApi({
    salao,
    repositorio: repositorio as Repositorio,
    verificarJwt,
    limites: criarLimites(Date.now),
    config,
    log: deps.log,
    deps,
  });
  const pedir = (metodo: string, caminho: string, corpo?: unknown) =>
    api.request(
      caminho,
      {
        method: metodo,
        headers: {
          authorization: `Bearer ${JWT}`,
          ...(corpo !== undefined && { "content-type": "application/json" }),
        },
        ...(corpo !== undefined && { body: JSON.stringify(corpo) }),
      },
      AMBIENTE_NODE,
    );
  return { pedir, linhas };
}

/** Reserva do dono cujo `daMesa` lança, contando os `liberar`. */
function reservaQueLanca() {
  const contagem = { liberar: 0 };
  const cerebro = {
    codigo: "K7M4Q",
    daMesa: () => {
      throw new Error(MENSAGEM);
    },
  } as unknown as Cerebro;
  const obter: Salao["obter"] = async () => ({
    cerebro,
    organizadorId: DONO,
    segredoTelao: "segredo-do-telao",
    liberar: () => {
      contagem.liberar += 1;
    },
  });
  return { obter, contagem };
}

function semSegredos(linhas: string[]) {
  const log = linhas.join("\n");
  expect(log).not.toContain(JWT);
  expect(log.toLowerCase()).not.toContain("bearer");
  expect(log).not.toContain("segredo-do-telao");
}

describe("caminho de erro interno da API", () => {
  it.each([
    ["encerrar", "POST", "/jogos/K7M4Q/encerrar", undefined],
    ["renomear", "PATCH", "/jogos/K7M4Q", { nome: "Ceia" }],
  ])(
    "daMesa que lança no %s vira 500 sem a mensagem e libera a reserva",
    async (_, metodo, caminho, corpo) => {
      const { obter, contagem } = reservaQueLanca();
      const { pedir, linhas } = montar(obter);
      const r = await pedir(metodo, caminho, corpo);
      expect(r.status).toBe(500);
      const texto = await r.text();
      expect(JSON.parse(texto)).toEqual({ erro: "interno" });
      expect(texto).not.toContain("desligado");
      expect(contagem.liberar).toBe(1);
      // o log tem o erro, sem o pedido
      expect(linhas.some((l) => l.includes("erroApi") && l.includes(MENSAGEM))).toBe(true);
      semSegredos(linhas);
    },
  );

  it("obter que lança um erro qualquer vira 500 sem a mensagem", async () => {
    const { pedir, linhas } = montar(async () => {
      throw new TypeError("falha inesperada no salão");
    });
    const r = await pedir("GET", "/jogos/K7M4Q/telao");
    expect(r.status).toBe(500);
    const texto = await r.text();
    expect(JSON.parse(texto)).toEqual({ erro: "interno" });
    expect(texto).not.toContain("falha inesperada");
    expect(linhas.some((l) => l.includes("erroApi") && l.includes("falha inesperada"))).toBe(true);
    semSegredos(linhas);
  });

  it("depois do 500 a API segue respondendo", async () => {
    const { obter, contagem } = reservaQueLanca();
    const { pedir } = montar(obter);
    expect((await pedir("POST", "/jogos/K7M4Q/encerrar")).status).toBe(500);
    const telao = await pedir("GET", "/jogos/K7M4Q/telao");
    expect(telao.status).toBe(200);
    expect(contagem.liberar).toBe(2);
  });
});

describe("JWT do organizador na API", () => {
  const semJogo: Salao["obter"] = async () => null;

  it("JWT inválido é 401", async () => {
    const { pedir } = montar(semJogo, async () => ({ ok: false, motivo: "invalido" }));
    const r = await pedir("GET", "/jogos/K7M4Q/telao");
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ erro: "naoAutenticado" });
  });

  it("JWKS fora do ar é 503 bancoIndisponivel, não 401", async () => {
    const { pedir } = montar(semJogo, async () => ({ ok: false, motivo: "indisponivel" }));
    const r = await pedir("GET", "/jogos/K7M4Q/telao");
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ erro: "bancoIndisponivel" });
  });
});

describe("links do telão e dos jogadores", () => {
  it("GET e POST do telão devolvem linkJogadores do URL_WEB", async () => {
    const obter: Salao["obter"] = async () => ({
      cerebro: { codigo: "K7M4Q" } as unknown as Cerebro,
      organizadorId: DONO,
      segredoTelao: "segredo-do-telao",
      liberar: () => {},
    });
    const { pedir } = montar(obter, verificarPadrao, { trocarSegredoTelao: async () => {} });
    const lido = await pedir("GET", "/jogos/K7M4Q/telao");
    expect(lido.status).toBe(200);
    expect(await lido.json()).toEqual({
      link: "http://web.teste/t/K7M4Q#segredo-do-telao",
      linkJogadores: "http://web.teste/K7M4Q",
    });
    const trocado = await pedir("POST", "/jogos/K7M4Q/telao");
    expect(trocado.status).toBe(200);
    const corpo = (await trocado.json()) as { link: string; linkJogadores: string };
    expect(corpo.linkJogadores).toBe("http://web.teste/K7M4Q");
    expect(corpo.link).toMatch(/^http:\/\/web\.teste\/t\/K7M4Q#/);
  });
});

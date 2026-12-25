import { describe, expect, it } from "vitest";
import { criarVerificadorJwt } from "../../../server/src/auth.ts";
import { criarContaOrganizador, envSupabase } from "../../../server/src/teste/supabase.ts";
import { CHAVE_SESSAO, criarSessao } from "./sessao.ts";

/** A sessão de verdade sobre um `Map`, no lugar do `localStorage`. */
function montar() {
  const env = envSupabase();
  const guardado = new Map<string, string>();
  const sessao = criarSessao({
    url: env.urlSupabase,
    chavePublica: env.chaveAnon,
    armazenamento: {
      getItem: (chave) => guardado.get(chave) ?? null,
      setItem: (chave, valor) => {
        guardado.set(chave, valor);
      },
      removeItem: (chave) => {
        guardado.delete(chave);
      },
    },
  });
  return { env, guardado, sessao };
}

describe("sessão do organizador contra o Supabase local", () => {
  it("entrar e jwt com o auth-js de verdade dão um JWT que o servidor aceita", async () => {
    const { id, email, senha } = await criarContaOrganizador();
    const { env, sessao } = montar();

    expect(await sessao.entrar(email, senha)).toBe("ok");
    const jwt = await sessao.jwt();
    expect(jwt).not.toBeNull();
    expect(await criarVerificadorJwt(env.urlSupabase)(jwt ?? "")).toEqual({ ok: true, sub: id });
    await sessao.sair();
  });

  it("senha errada contra o Supabase local é credenciais", async () => {
    const { email } = await criarContaOrganizador();
    const { guardado, sessao } = montar();

    expect(await sessao.entrar(email, crypto.randomUUID())).toBe("credenciais");
    expect(guardado.has(CHAVE_SESSAO)).toBe(false);
    expect(await sessao.jwt()).toBeNull();
  });

  it("sair local apaga a sessão do armazenamento", async () => {
    const { email, senha } = await criarContaOrganizador();
    const { guardado, sessao } = montar();
    expect(await sessao.entrar(email, senha)).toBe("ok");
    expect(guardado.has(CHAVE_SESSAO)).toBe(true);

    await sessao.sair();

    expect([...guardado.keys()].filter((chave) => chave.startsWith(CHAVE_SESSAO))).toEqual([]);
    expect(sessao.estado()).toEqual({ tipo: "sem" });
    expect(await sessao.jwt()).toBeNull();
  });
});

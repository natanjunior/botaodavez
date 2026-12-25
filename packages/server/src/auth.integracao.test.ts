import { createRemoteJWKSet } from "jose";
import { describe, expect, it } from "vitest";
import { criarVerificadorJwt } from "./auth.ts";
import { criarOrganizador, envSupabase } from "./teste/supabase.ts";

describe("autenticação contra o Supabase local", () => {
  it("JWT do Supabase local é aceito e devolve o id", async () => {
    const { id, jwt } = await criarOrganizador();
    const verificar = criarVerificadorJwt(envSupabase().urlSupabase);
    expect(await verificar(jwt)).toEqual({ ok: true, sub: id });
  });

  it("JWT com emissor errado é recusado", async () => {
    const { jwt } = await criarOrganizador();
    // as chaves são as verdadeiras: só o emissor esperado muda
    const jwks = createRemoteJWKSet(
      new URL(`${envSupabase().urlSupabase}/auth/v1/.well-known/jwks.json`),
    );
    const verificar = criarVerificadorJwt("http://outro-projeto.teste", jwks);
    expect(await verificar(jwt)).toEqual({ ok: false, motivo: "invalido" });
  });
});

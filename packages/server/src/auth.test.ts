import { type CryptoKey, createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { criarVerificadorJwt, hashToken, segredoIgual } from "./auth.ts";

const URL_SUPABASE = "http://supabase.teste";

let chavePrivada: CryptoKey;
let verificar: (jwt: string) => Promise<string | null>;

beforeAll(async () => {
  const par = await generateKeyPair("ES256");
  chavePrivada = par.privateKey;
  const publica = { ...(await exportJWK(par.publicKey)), kid: "local", alg: "ES256" };
  verificar = criarVerificadorJwt(URL_SUPABASE, createLocalJWKSet({ keys: [publica] }));
});

/** JWT ES256 no formato do Supabase; `claims` sobrescreve o que o teste quiser quebrar. */
function assinar(claims: Record<string, unknown> = {}): Promise<string> {
  const agora = Math.floor(Date.now() / 1000);
  return new SignJWT({
    iss: `${URL_SUPABASE}/auth/v1`,
    aud: "authenticated",
    sub: "org-1",
    exp: agora + 60,
    ...claims,
  })
    .setProtectedHeader({ alg: "ES256", kid: "local" })
    .sign(chavePrivada);
}

describe("hashToken e segredoIgual", () => {
  it("hashToken é estável e não é o token", () => {
    const hash = hashToken("abc");
    expect(hash).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(hashToken("abc")).toBe(hash);
    expect(hashToken("abd")).not.toBe(hash);
  });

  it("segredoIgual com tamanhos diferentes é false sem lançar", () => {
    expect(segredoIgual("abc", "abcdef")).toBe(false);
    expect(segredoIgual("", "a")).toBe(false);
    expect(segredoIgual("abc", "abd")).toBe(false);
    expect(segredoIgual("abc", "abc")).toBe(true);
  });
});

describe("criarVerificadorJwt", () => {
  it("verificador devolve null para lixo e para JWT HS256", async () => {
    const hs256 = await new SignJWT({ sub: "org-1" })
      .setProtectedHeader({ alg: "HS256", kid: "local" })
      .setIssuer(`${URL_SUPABASE}/auth/v1`)
      .setAudience("authenticated")
      .setExpirationTime("1m")
      .sign(new TextEncoder().encode("um-segredo-compartilhado-de-32-bytes!"));

    expect(await verificar("")).toBeNull();
    expect(await verificar("lixo")).toBeNull();
    expect(await verificar("a.b.c")).toBeNull();
    expect(await verificar(hs256)).toBeNull();
  });

  it("verificador aceita ES256 assinado pela chave local e devolve o sub", async () => {
    expect(await verificar(await assinar())).toBe("org-1");
  });

  it("verificador devolve null para emissor, audiência, validade ou sub errados", async () => {
    const passado = Math.floor(Date.now() / 1000) - 60;
    expect(await verificar(await assinar({ iss: "http://outro/auth/v1" }))).toBeNull();
    expect(await verificar(await assinar({ aud: "anon" }))).toBeNull();
    expect(await verificar(await assinar({ exp: passado }))).toBeNull();
    expect(await verificar(await assinar({ sub: "" }))).toBeNull();
  });

  it("verificador devolve null para JWT sem validade", async () => {
    // undefined some na serialização: o token sai sem a claim
    expect(await verificar(await assinar({ exp: undefined }))).toBeNull();
  });

  it("verificador devolve null para sub que não é texto", async () => {
    expect(await verificar(await assinar({ sub: 5 }))).toBeNull();
    expect(await verificar(await assinar({ sub: undefined }))).toBeNull();
  });

  it("verificador devolve null sem lançar quando o JWKS falha", async () => {
    const semChaves = criarVerificadorJwt(URL_SUPABASE, () => {
      throw new Error("sem rede");
    });
    expect(await semChaves(await assinar())).toBeNull();
  });
});

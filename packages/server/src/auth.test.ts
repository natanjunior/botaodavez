import {
  type CryptoKey,
  createLocalJWKSet,
  errors,
  exportJWK,
  generateKeyPair,
  SignJWT,
} from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { criarVerificadorJwt, hashToken, segredoIgual, type VerificarJwt } from "./auth.ts";

const URL_SUPABASE = "http://supabase.teste";

let chavePrivada: CryptoKey;
let verificar: VerificarJwt;
const INVALIDO = { ok: false, motivo: "invalido" };
const INDISPONIVEL = { ok: false, motivo: "indisponivel" };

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
  it("verificador recusa como inválido lixo e JWT HS256", async () => {
    const hs256 = await new SignJWT({ sub: "org-1" })
      .setProtectedHeader({ alg: "HS256", kid: "local" })
      .setIssuer(`${URL_SUPABASE}/auth/v1`)
      .setAudience("authenticated")
      .setExpirationTime("1m")
      .sign(new TextEncoder().encode("um-segredo-compartilhado-de-32-bytes!"));

    expect(await verificar("")).toEqual(INVALIDO);
    expect(await verificar("lixo")).toEqual(INVALIDO);
    expect(await verificar("a.b.c")).toEqual(INVALIDO);
    expect(await verificar(hs256)).toEqual(INVALIDO);
  });

  it("verificador aceita ES256 assinado pela chave local e devolve o sub", async () => {
    expect(await verificar(await assinar())).toEqual({ ok: true, sub: "org-1" });
  });

  it("verificador recusa como inválido emissor, audiência, validade ou sub errados", async () => {
    const passado = Math.floor(Date.now() / 1000) - 60;
    expect(await verificar(await assinar({ iss: "http://outro/auth/v1" }))).toEqual(INVALIDO);
    expect(await verificar(await assinar({ aud: "anon" }))).toEqual(INVALIDO);
    expect(await verificar(await assinar({ exp: passado }))).toEqual(INVALIDO);
    expect(await verificar(await assinar({ sub: "" }))).toEqual(INVALIDO);
  });

  it("verificador recusa como inválido JWT sem validade", async () => {
    // undefined some na serialização: o token sai sem a claim
    expect(await verificar(await assinar({ exp: undefined }))).toEqual(INVALIDO);
  });

  it("verificador recusa como inválido sub que não é texto", async () => {
    expect(await verificar(await assinar({ sub: 5 }))).toEqual(INVALIDO);
    expect(await verificar(await assinar({ sub: undefined }))).toEqual(INVALIDO);
  });

  it("verificador dá indisponível sem lançar quando o JWKS falha", async () => {
    const semRede = criarVerificadorJwt(URL_SUPABASE, () => {
      throw new TypeError("fetch failed");
    });
    expect(await semRede(await assinar())).toEqual(INDISPONIVEL);
    const demorou = criarVerificadorJwt(URL_SUPABASE, () => {
      throw new errors.JWKSTimeout();
    });
    expect(await demorou(await assinar())).toEqual(INDISPONIVEL);
    const respostaRuim = criarVerificadorJwt(URL_SUPABASE, () => {
      throw new errors.JWKSInvalid();
    });
    expect(await respostaRuim(await assinar())).toEqual(INDISPONIVEL);
    // o `createRemoteJWKSet` lança o genérico quando o JWKS não responde 200
    const naoOk = criarVerificadorJwt(URL_SUPABASE, () => {
      throw new errors.JOSEError("Expected 200 OK from the JSON Web Key Set HTTP response");
    });
    expect(await naoOk(await assinar())).toEqual(INDISPONIVEL);
  });

  it("verificador dá indisponível com o JWKS fora do ar de verdade", async () => {
    const foraDoAr = criarVerificadorJwt("http://127.0.0.1:1");
    expect(await foraDoAr(await assinar())).toEqual(INDISPONIVEL);
  });

  it("chave que não está no JWKS é inválido, não indisponível", async () => {
    const outra = await generateKeyPair("ES256");
    const deOutraChave = await new SignJWT({ sub: "org-1" })
      .setProtectedHeader({ alg: "ES256", kid: "outra" })
      .setIssuer(`${URL_SUPABASE}/auth/v1`)
      .setAudience("authenticated")
      .setExpirationTime("1m")
      .sign(outra.privateKey);
    expect(await verificar(deOutraChave)).toEqual(INVALIDO);
  });
});

import { createHash, timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, errors, type JWTVerifyGetKey, jwtVerify } from "jose";

const sha256 = (texto: string): Buffer => createHash("sha256").update(texto).digest();

/** SHA-256 em hex do token do aparelho: é o valor de `identidade` no domínio. */
export function hashToken(token: string): string {
  return sha256(token).toString("hex");
}

/** Compara em tempo constante. Passa os dois pelo SHA-256 para o tamanho não vazar. */
export function segredoIgual(a: string, b: string): boolean {
  return timingSafeEqual(sha256(a), sha256(b));
}

/**
 * O resultado do JWT do organizador. `invalido`: vencido, assinatura, emissor, audiência ou
 * algoritmo errados, sem `exp`, `sub` que não é texto, chave fora do JWKS. `indisponivel`: não
 * deu para buscar o JWKS (rede, prazo, resposta ruim); o token pode estar certo.
 */
export type ResultadoJwt =
  | { ok: true; sub: string }
  | { ok: false; motivo: "invalido" | "indisponivel" };
export type VerificarJwt = (jwt: string) => Promise<ResultadoJwt>;

/**
 * Códigos do jose que dizem que o JWKS não veio: o prazo, a resposta que não é um JWKS e o
 * genérico (o `createRemoteJWKSet` o usa para a resposta que não é 200). Erro sem código do jose
 * (o `fetch` que falha, por exemplo) também conta como indisponível.
 */
const JWKS_INDISPONIVEL = new Set(["ERR_JWKS_TIMEOUT", "ERR_JWKS_INVALID", "ERR_JOSE_GENERIC"]);

function motivoDe(e: unknown): "invalido" | "indisponivel" {
  if (!(e instanceof errors.JOSEError)) return "indisponivel";
  return JWKS_INDISPONIVEL.has(e.code) ? "indisponivel" : "invalido";
}

/** Verificador do JWT do organizador (Supabase Auth, ES256). Nunca lança. */
export function criarVerificadorJwt(
  urlSupabase: string,
  jwks: JWTVerifyGetKey = createRemoteJWKSet(
    new URL(`${urlSupabase}/auth/v1/.well-known/jwks.json`),
  ),
): VerificarJwt {
  const opcoes = {
    issuer: `${urlSupabase}/auth/v1`,
    audience: "authenticated",
    algorithms: ["ES256"],
    // o jose só confere o `exp` quando ele vem: exigir fecha o token sem validade
    requiredClaims: ["exp"],
  };
  return async (jwt) => {
    try {
      const { payload } = await jwtVerify(jwt, jwks, opcoes);
      // o tipo diz texto, mas a claim vem do token e não é conferida pelo jose
      return typeof payload.sub === "string" && payload.sub !== ""
        ? { ok: true, sub: payload.sub }
        : { ok: false, motivo: "invalido" };
    } catch (e) {
      return { ok: false, motivo: motivoDe(e) };
    }
  };
}

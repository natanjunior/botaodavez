import { createHash, timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, type JWTVerifyGetKey, jwtVerify } from "jose";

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
 * Verificador do JWT do organizador (Supabase Auth, ES256). Devolve o `sub`, ou `null` para
 * qualquer falha, inclusive a de buscar o JWKS. Nunca lança.
 */
export function criarVerificadorJwt(
  urlSupabase: string,
  jwks: JWTVerifyGetKey = createRemoteJWKSet(
    new URL(`${urlSupabase}/auth/v1/.well-known/jwks.json`),
  ),
): (jwt: string) => Promise<string | null> {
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
      return typeof payload.sub === "string" && payload.sub !== "" ? payload.sub : null;
    } catch {
      return null;
    }
  };
}

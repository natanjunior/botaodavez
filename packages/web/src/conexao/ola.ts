import type { Ola } from "@bdv/domain";

/**
 * O JWT da sessão do organizador neste aparelho, que vai no `ola` do jogador para o servidor
 * reconhecer o organizador jogando (RN-65). Na E4 não há sessão: devolve `null`. A E5 liga à
 * sessão do Supabase (aí ele fica assíncrono).
 */
export function jwtDoOrganizador(): string | null | Promise<string | null> {
  return null;
}

type OlaJogador = Extract<Ola, { papel: "jogador" }>;

function montar(token: string, jwt: string | null): OlaJogador {
  return jwt === null
    ? { tipo: "ola", papel: "jogador", token }
    : { tipo: "ola", papel: "jogador", token, jwt };
}

/**
 * O `ola` do jogador, chamado a cada abertura da conexão. O token é lido a cada chamada, para o
 * "entrar como outra pessoa" valer na próxima abertura. Síncrono quando o `jwt` não é `Promise`.
 */
export function olaDoJogador(p: {
  token: () => string;
  jwt?: () => string | null | Promise<string | null>;
}): () => Ola | Promise<Ola> {
  const lerJwt = p.jwt ?? jwtDoOrganizador;
  return () => {
    const token = p.token();
    const jwt = lerJwt();
    if (jwt instanceof Promise) return jwt.then((pronto) => montar(token, pronto));
    return montar(token, jwt);
  };
}

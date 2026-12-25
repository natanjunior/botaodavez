import type { Ola } from "@bdv/domain";
import { armazenamentoSeguro } from "../aparelho/armazenamento.ts";
// Só as constantes (arquivo sem import): o celular importa este módulo e não pode puxar o auth-js.
import { CHAVE_SESSAO, PRAZO_JWT_MS } from "../organizador/constantesSessao.ts";

/** Rejeita com `Error("prazo")` se a promessa não acabar em `ms`; a mensagem nunca leva dado. */
export function comPrazo<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolver, rejeitar) => {
    const relogio = setTimeout(() => rejeitar(new Error("prazo")), ms);
    p.then(
      (valor) => {
        clearTimeout(relogio);
        resolver(valor);
      },
      (erro: unknown) => {
        clearTimeout(relogio);
        rejeitar(erro);
      },
    );
  });
}

/**
 * O JWT da sessão do organizador neste aparelho, que vai no `ola` do jogador para o servidor
 * reconhecer o organizador jogando (RN-65). Sem a chave `bdv:sessao` no `localStorage`, `null`
 * na hora, sem carregar o auth-js. Com ela, carrega a sessão por `import()`: o prazo cobre o
 * download do pedaço do pacote **e** o `jwt()`, para o `ola` nunca passar do `PRAZO_OLA_MS`.
 */
export function jwtDoOrganizador(): string | null | Promise<string | null> {
  if (armazenamentoSeguro().getItem(CHAVE_SESSAO) === null) return null;
  return comPrazo(
    import("../organizador/sessaoDaPagina.ts").then((m) => m.sessaoDaPagina().jwt()),
    PRAZO_JWT_MS,
  );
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
 * Com `jwt` assíncrono, prazo estourado ou falha mandam o `ola` sem ele (o jogador joga igual).
 */
export function olaDoJogador(p: {
  token: () => string;
  jwt?: () => string | null | Promise<string | null>;
}): () => Ola | Promise<Ola> {
  const lerJwt = p.jwt ?? jwtDoOrganizador;
  return () => {
    const token = p.token();
    let jwt: string | null | Promise<string | null>;
    try {
      jwt = lerJwt();
    } catch {
      jwt = null;
    }
    if (jwt instanceof Promise) {
      return jwt.then(
        (pronto) => montar(token, pronto),
        () => montar(token, null),
      );
    }
    return montar(token, jwt);
  };
}

/** Espera até `fim` (base do `Date.now()`), na hora se já passou. */
function esperarAte(fim: number): Promise<void> {
  const restante = fim - Date.now();
  if (restante <= 0) return Promise.resolve();
  return new Promise((resolver) => setTimeout(resolver, restante));
}

/**
 * O `ola` da mesa: sempre com o JWT (sem padrão de propósito: um padrão que lesse a sessão pediria
 * import estático dela aqui). Rejeita com prazo, falha ou `null`, mas nunca antes de
 * `PRAZO_JWT_MS` desde o início: a conexão reconecta na hora quando o `ola` rejeita, e sem essa
 * espera uma falha rápida do Auth abriria um WebSocket atrás do outro.
 */
export function olaDaMesa(p: { jwt: () => Promise<string | null> }): () => Promise<Ola> {
  return async () => {
    const fim = Date.now() + PRAZO_JWT_MS;
    let jwt: string | null;
    try {
      jwt = await comPrazo(p.jwt(), PRAZO_JWT_MS);
    } catch {
      jwt = null;
    }
    if (jwt === null) {
      await esperarAte(fim);
      throw new Error("semJwt");
    }
    return { tipo: "ola", papel: "organizador", jwt };
  };
}

/** O `ola` do telão: o segredo do link, síncrono. */
export function olaDoTelao(segredo: string): () => Ola {
  return () => ({ tipo: "ola", papel: "telao", segredo });
}

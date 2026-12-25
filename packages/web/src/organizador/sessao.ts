import {
  type AuthError,
  GoTrueClient,
  isAuthApiError,
  isAuthRetryableFetchError,
  isAuthSessionMissingError,
  type Session,
} from "@supabase/auth-js";
import { CHAVE_SESSAO } from "./constantesSessao.ts";

// Sem React e sem `import.meta.env`: roda em Node no teste de integração.
export { CHAVE_SESSAO, PRAZO_JWT_MS } from "./constantesSessao.ts";

export type ResultadoEntrar = "ok" | "credenciais" | "indisponivel" | "limite";
export type EstadoSessao =
  | { tipo: "carregando" }
  | { tipo: "sem" }
  | { tipo: "com"; email: string };
/** O armazenamento que o auth-js aceita; o `localStorage` serve. */
export type Armazenamento = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type Sessao = {
  entrar(email: string, senha: string): Promise<ResultadoEntrar>;
  /** Muda o estado para `sem` na hora; `signOut({ scope: "local" })` com prazo de 3 s; no fim, apaga as chaves `bdv:sessao*` aconteça o que acontecer. */
  sair(): Promise<void>;
  /** O access_token válido (o auth-js renova perto do vencimento), `null` sem sessão. Espera um `renovar()` em curso. Rejeita com `Error("prazo")` depois de `prazoMs`. */
  jwt(prazoMs?: number): Promise<string | null>;
  /** Força `refreshSession()` uma vez (chamadas simultâneas dividem a mesma). Erro de credencial → `sair()` e `null`; falha de rede → `null` sem sair. */
  renovar(): Promise<string | null>;
  estado(): EstadoSessao;
  assinar(ouvinte: () => void): () => void;
};

/** Quanto o SAIR espera o Auth responder antes de limpar por conta própria. */
const PRAZO_SAIR_MS = 3000;

/** As chaves que o auth-js grava junto da sessão (usuário à parte e verificador do PKCE). */
const SUFIXOS = ["", "-user", "-code-verifier"];

/** Rejeita com `Error("prazo")` se a promessa não acabar em `ms`; a mensagem nunca leva dado. */
function comPrazo<T>(promessa: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolver, rejeitar) => {
    const relogio = setTimeout(() => rejeitar(new Error("prazo")), ms);
    promessa.then(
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

/** Pelo tipo e pelo status do erro do auth-js, nunca pela mensagem. */
function resultadoDoErro(erro: AuthError): ResultadoEntrar {
  if (isAuthApiError(erro)) {
    if (erro.status === 400) return "credenciais";
    if (erro.status === 429) return "limite";
  }
  return "indisponivel";
}

/** O refresh token foi recusado (não é rede nem servidor fora): a sessão morreu. */
function credencialRecusada(erro: AuthError): boolean {
  if (isAuthSessionMissingError(erro)) return true;
  if (isAuthRetryableFetchError(erro)) return false;
  return isAuthApiError(erro) && erro.status >= 400 && erro.status < 500 && erro.status !== 429;
}

function apagarChaves(armazenamento: Armazenamento) {
  for (const sufixo of SUFIXOS) armazenamento.removeItem(`${CHAVE_SESSAO}${sufixo}`);
  // O `localStorage` deixa listar: apaga também o que o auth-js tenha criado com outro sufixo.
  const listavel = armazenamento as Partial<Pick<Storage, "key" | "length">>;
  if (typeof listavel.key !== "function" || typeof listavel.length !== "number") return;
  const achadas: string[] = [];
  for (let i = 0; i < listavel.length; i++) {
    const chave = listavel.key(i);
    if (chave?.startsWith(CHAVE_SESSAO)) achadas.push(chave);
  }
  for (const chave of achadas) armazenamento.removeItem(chave);
}

function estadoDe(sessao: Session | null): EstadoSessao {
  return sessao === null ? { tipo: "sem" } : { tipo: "com", email: sessao.user.email ?? "" };
}

function mesmoEstado(a: EstadoSessao, b: EstadoSessao): boolean {
  if (a.tipo !== b.tipo) return false;
  return a.tipo !== "com" || (b.tipo === "com" && a.email === b.email);
}

export function criarSessao(p: {
  /** Base do projeto (`https://x.supabase.co` ou a origem da página); o cliente usa `${url}/auth/v1`. */
  url: string;
  /** Sem chave: nenhum cliente é criado, `entrar` → "indisponivel", `estado` → `sem`. */
  chavePublica: string | undefined;
  armazenamento: Armazenamento;
  fetch?: typeof fetch;
}): Sessao {
  const { armazenamento } = p;
  const ouvintes = new Set<() => void>();
  let atual: EstadoSessao = p.chavePublica ? { tipo: "carregando" } : { tipo: "sem" };

  function mudar(novo: EstadoSessao) {
    if (mesmoEstado(atual, novo)) return;
    atual = novo;
    for (const ouvinte of [...ouvintes]) ouvinte();
  }

  const base = {
    estado: () => atual,
    assinar(ouvinte: () => void) {
      ouvintes.add(ouvinte);
      return () => {
        ouvintes.delete(ouvinte);
      };
    },
  };

  if (!p.chavePublica) {
    return {
      ...base,
      entrar: async () => "indisponivel",
      sair: async () => apagarChaves(armazenamento),
      jwt: async () => null,
      renovar: async () => null,
    };
  }

  const cliente = new GoTrueClient({
    url: `${p.url}/auth/v1`,
    headers: { apikey: p.chavePublica },
    storageKey: CHAVE_SESSAO,
    storage: armazenamento,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    ...(p.fetch === undefined ? {} : { fetch: p.fetch }),
  });

  // Só muda o estado aqui: chamar o cliente dentro do ouvinte do auth-js trava.
  cliente.onAuthStateChange((evento, sessao) => {
    if (evento === "SIGNED_OUT") mudar({ tipo: "sem" });
    else if ((evento === "SIGNED_IN" || evento === "TOKEN_REFRESHED") && sessao !== null)
      mudar(estadoDe(sessao));
  });

  cliente.getSession().then(
    ({ data }) => {
      if (atual.tipo === "carregando") mudar(estadoDe(data.session));
    },
    () => {
      if (atual.tipo === "carregando") mudar({ tipo: "sem" });
    },
  );

  let renovando: Promise<string | null> | null = null;

  async function sair() {
    mudar({ tipo: "sem" });
    try {
      await comPrazo(cliente.signOut({ scope: "local" }), PRAZO_SAIR_MS);
    } catch {
      // Auth fora ou lento: a limpeza abaixo vale do mesmo jeito.
    } finally {
      apagarChaves(armazenamento);
    }
  }

  async function lerJwt(): Promise<string | null> {
    if (renovando !== null) await renovando;
    const { data, error } = await cliente.getSession();
    if (error !== null || data.session === null) return null;
    return data.session.access_token;
  }

  return {
    ...base,
    sair,

    async entrar(email, senha) {
      try {
        const { data, error } = await cliente.signInWithPassword({ email, password: senha });
        if (error !== null) return resultadoDoErro(error);
        if (data.session === null) return "indisponivel";
        mudar(estadoDe(data.session));
        return "ok";
      } catch {
        return "indisponivel";
      }
    },

    jwt(prazoMs) {
      const leitura = lerJwt().catch(() => null);
      return prazoMs === undefined ? leitura : comPrazo(leitura, prazoMs);
    },

    renovar() {
      renovando ??= (async () => {
        try {
          const { data, error } = await cliente.refreshSession();
          if (error === null && data.session !== null) {
            mudar(estadoDe(data.session));
            return data.session.access_token;
          }
          if (error !== null && credencialRecusada(error)) await sair();
          return null;
        } catch {
          return null;
        } finally {
          renovando = null;
        }
      })();
      return renovando;
    },
  };
}

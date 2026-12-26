import { readFileSync } from "node:fs";
import { importJWK, SignJWT } from "jose";
import type { Sql } from "postgres";

/** Ambiente do Supabase local para os testes de integração. */
export type EnvSupabase = {
  urlBanco: string;
  urlSupabase: string;
  chaveAnon: string;
  chaveServico: string;
};

const NOMES = {
  urlBanco: "BDV_TESTE_URL_BANCO",
  urlSupabase: "BDV_TESTE_URL_SUPABASE",
  chaveAnon: "BDV_TESTE_CHAVE_ANON",
  chaveServico: "BDV_TESTE_CHAVE_SERVICO",
} as const;

export function envSupabase(): EnvSupabase {
  const valores: Partial<EnvSupabase> = {};
  const faltam: string[] = [];
  for (const [campo, nome] of Object.entries(NOMES) as [keyof EnvSupabase, string][]) {
    const valor = process.env[nome]?.trim();
    if (valor) valores[campo] = valor;
    else faltam.push(nome);
  }
  if (faltam.length > 0) {
    throw new Error(
      `Faltam variáveis do Supabase local: ${faltam.join(", ")}. ` +
        "Suba o Supabase e rode `supabase status -o env` (o script `pnpm -s supabase:env` " +
        "imprime as BDV_TESTE_* prontas para exportar).",
    );
  }
  return {
    ...(valores as EnvSupabase),
    urlSupabase: (valores.urlSupabase ?? "").replace(/\/+$/, ""),
  };
}

async function exigirOk(resposta: Response, passo: string): Promise<unknown> {
  const corpo: unknown = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    throw new Error(`${passo} falhou com ${resposta.status}: ${JSON.stringify(corpo)}`);
  }
  return corpo;
}

/**
 * Cria a conta de um organizador no Auth local pela API admin (o cadastro público está desligado,
 * D-54), com e-mail e senha aleatórios, sem entrar.
 */
export async function criarContaOrganizador(): Promise<{
  id: string;
  email: string;
  senha: string;
}> {
  const env = envSupabase();
  const email = `org-${crypto.randomUUID()}@teste.local`;
  const senha = crypto.randomUUID();

  const criado = (await exigirOk(
    await fetch(`${env.urlSupabase}/auth/v1/admin/users`, {
      method: "POST",
      headers: {
        apikey: env.chaveServico,
        authorization: `Bearer ${env.chaveServico}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ email, password: senha, email_confirm: true }),
    }),
    "Criar organizador",
  )) as { id: string };

  return { id: criado.id, email, senha };
}

/** Cria a conta e entra com e-mail e senha para obter o JWT. */
export async function criarOrganizador(): Promise<{ id: string; jwt: string }> {
  const env = envSupabase();
  const { id, email, senha } = await criarContaOrganizador();

  const sessao = (await exigirOk(
    await fetch(`${env.urlSupabase}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: env.chaveAnon, "content-type": "application/json" },
      body: JSON.stringify({ email, password: senha }),
    }),
    "Entrar como organizador",
  )) as { access_token: string };

  return { id, jwt: sessao.access_token };
}

/**
 * JWT do organizador já vencido, assinado com a chave do Supabase local
 * (`supabase/signing_keys.json`, gerado pelo `pnpm supabase:chaves`): só a validade está errada.
 */
export async function jwtVencido(sub: string): Promise<string> {
  const caminho = new URL("../../../../supabase/signing_keys.json", import.meta.url);
  type Chave = { kty: string; crv: string; x: string; y: string; d: string; kid: string };
  const [chave] = JSON.parse(readFileSync(caminho, "utf8")) as Chave[];
  if (chave === undefined) throw new Error("supabase/signing_keys.json sem chave");
  // só o material da chave: o `key_ops` do arquivo traz também o `verify`, que a privada recusa
  const { kty, crv, x, y, d } = chave;
  const privada = await importJWK({ kty, crv, x, y, d }, "ES256");
  const agora = Math.floor(Date.now() / 1000);
  return new SignJWT({ sub, role: "authenticated" })
    .setProtectedHeader({ alg: "ES256", kid: chave.kid, typ: "JWT" })
    .setIssuer(`${envSupabase().urlSupabase}/auth/v1`)
    .setAudience("authenticated")
    .setIssuedAt(agora - 7200)
    .setExpirationTime(agora - 3600)
    .sign(privada);
}

/** Apaga a conta do Auth local pela API admin (a fumaça do `e2e-completo/` cria uma por execução). */
export async function apagarConta(id: string): Promise<void> {
  const env = envSupabase();
  const resposta = await fetch(`${env.urlSupabase}/auth/v1/admin/users/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { apikey: env.chaveServico, authorization: `Bearer ${env.chaveServico}` },
  });
  await exigirOk(resposta, "Apagar organizador");
}

/**
 * Apaga de verdade os jogos de um organizador e tudo que pende deles, das folhas para a raiz: a FK
 * de `jogos.organizador_id` não tem `on delete`, e sem isto a conta não sai do Auth.
 */
export async function apagarJogosDe(sql: Sql, organizadorId: string): Promise<void> {
  await sql.begin(async (tx) => {
    // um fragmento novo a cada uso: o do postgres.js é uma consulta, não um texto
    const jogos = () => tx`select codigo from jogos where organizador_id = ${organizadorId}::uuid`;
    const participacoes = () => tx`select id from participacoes where jogo in (${jogos()})`;
    await tx`delete from respostas where rodada in (select id from rodadas where jogo in (${jogos()}))`;
    await tx`delete from presenca where participacao in (${participacoes()})`;
    await tx`delete from sessoes where participacao in (${participacoes()})`;
    await tx`delete from rodadas where jogo in (${jogos()})`;
    await tx`delete from participacoes where jogo in (${jogos()})`;
    await tx`delete from jogos where organizador_id = ${organizadorId}::uuid`;
  });
}

/** Um só `truncate` para todas as tabelas do jogo, por causa das FKs. */
export async function limparBanco(sql: Sql): Promise<void> {
  await sql`truncate respostas, presenca, sessoes, rodadas, participacoes, jogos`;
}

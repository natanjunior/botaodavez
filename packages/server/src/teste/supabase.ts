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
 * Cria um organizador no Auth local pela API admin (o cadastro público está desligado, D-54) e
 * entra com e-mail e senha para obter o JWT.
 */
export async function criarOrganizador(): Promise<{ id: string; jwt: string }> {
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

  const sessao = (await exigirOk(
    await fetch(`${env.urlSupabase}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: env.chaveAnon, "content-type": "application/json" },
      body: JSON.stringify({ email, password: senha }),
    }),
    "Entrar como organizador",
  )) as { access_token: string };

  return { id: criado.id, jwt: sessao.access_token };
}

/** Um só `truncate` para todas as tabelas do jogo, por causa das FKs. */
export async function limparBanco(sql: Sql): Promise<void> {
  await sql`truncate respostas, presenca, sessoes, rodadas, participacoes, jogos`;
}

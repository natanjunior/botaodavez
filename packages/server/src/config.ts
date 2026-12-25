export type Config = {
  porta: number;
  urlBanco: string;
  urlSupabase: string;
  origens: string[];
  cabecalhoIp: string | null;
  saltosProxy: number;
  urlWeb: string;
  prepararConsultas: boolean;
};

/** Variável vazia conta como ausente. */
export function lerConfig(env: Record<string, string | undefined>): Config {
  const faltam: string[] = [];
  const obrigatoria = (nome: string): string => {
    const valor = env[nome]?.trim();
    if (!valor) faltam.push(nome);
    return valor ?? "";
  };
  const inteiro = (nome: string, padrao: number): number => {
    const valor = Number(env[nome]?.trim() || padrao);
    if (!Number.isInteger(valor) || valor < 0) {
      throw new Error(`Variável ${nome} precisa ser um número inteiro`);
    }
    return valor;
  };

  const urlBanco = obrigatoria("URL_BANCO");
  const urlSupabase = obrigatoria("URL_SUPABASE").replace(/\/+$/, "");
  // Como o navegador manda o `Origin`: esquema e host em minúsculas, sem barra nem caminho.
  const origens = (env.ORIGENS ?? "")
    .split(",")
    .map((origem) => origem.trim())
    .filter(Boolean)
    .map(normalizarOrigem);
  if (origens.length === 0) faltam.push("ORIGENS");
  // sem a barra do fim: o link do telão é `${urlWeb}/t/...`
  const urlWeb = obrigatoria("URL_WEB").replace(/\/+$/, "");
  if (faltam.length > 0) throw new Error(`Faltam variáveis de ambiente: ${faltam.join(", ")}`);

  return {
    porta: inteiro("PORTA", 8787),
    urlBanco,
    urlSupabase,
    origens,
    cabecalhoIp: env.CABECALHO_IP?.trim() || null,
    saltosProxy: inteiro("SALTOS_PROXY", 1),
    urlWeb,
    prepararConsultas: booleano("PREPARAR_CONSULTAS", env.PREPARAR_CONSULTAS, true),
  };
}

function normalizarOrigem(origem: string): string {
  let url: URL;
  try {
    url = new URL(origem);
  } catch {
    throw new Error(`Variável ORIGENS tem uma origem que não é URL: ${origem}`);
  }
  if (url.origin === "null") throw new Error(`Variável ORIGENS tem uma origem inválida: ${origem}`);
  return url.origin;
}

/** `true` ou `false`, sem diferença de maiúsculas; vazia ou ausente dá o padrão. */
function booleano(nome: string, valor: string | undefined, padrao: boolean): boolean {
  const texto = valor?.trim().toLowerCase() ?? "";
  if (texto === "") return padrao;
  if (texto === "true") return true;
  if (texto === "false") return false;
  throw new Error(`Variável ${nome} precisa ser true ou false`);
}

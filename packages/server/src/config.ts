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
  const origens = (env.ORIGENS ?? "")
    .split(",")
    .map((origem) => origem.trim())
    .filter(Boolean);
  if (origens.length === 0) faltam.push("ORIGENS");
  const urlWeb = obrigatoria("URL_WEB");
  if (faltam.length > 0) throw new Error(`Faltam variáveis de ambiente: ${faltam.join(", ")}`);

  return {
    porta: inteiro("PORTA", 8787),
    urlBanco,
    urlSupabase,
    origens,
    cabecalhoIp: env.CABECALHO_IP?.trim() || null,
    saltosProxy: inteiro("SALTOS_PROXY", 1),
    urlWeb,
    prepararConsultas: env.PREPARAR_CONSULTAS?.trim() !== "false",
  };
}

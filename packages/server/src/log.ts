export type Log = {
  info(msg: string, dados?: Record<string, unknown>): void;
  aviso(msg: string, dados?: Record<string, unknown>): void;
  erro(msg: string, dados?: Record<string, unknown>): void;
};

/** Em minúsculas: a chave é comparada sem olhar maiúsculas (`Authorization`, `JWT`). */
const SEGREDOS = new Set([
  "token",
  "jwt",
  "segredo",
  "identidade",
  "authorization",
  "senha",
  "segredotelao",
]);

const omitir = (chave: string, valor: unknown) =>
  SEGREDOS.has(chave.toLowerCase()) ? "[omitido]" : valor;

export function criarLog(
  saida: (linha: string) => void = (linha) => process.stdout.write(`${linha}\n`),
): Log {
  const escrever = (nivel: string) => (msg: string, dados?: Record<string, unknown>) => {
    let linha: string;
    try {
      linha = JSON.stringify({ nivel, msg, dados }, omitir);
    } catch {
      // referência circular, BigInt, `toJSON` que lança: a linha sai sem os dados
      linha = JSON.stringify({ nivel, msg, dados: "[não serializável]" });
    }
    saida(linha);
  };
  return { info: escrever("info"), aviso: escrever("aviso"), erro: escrever("erro") };
}

/**
 * `String(e)` que nunca lança: o `toString` de um objeto lançado pode lançar ou nem existir
 * (`Object.create(null)`). Sem texto, devolve um marcador fixo.
 */
export function descreverErro(e: unknown): string {
  try {
    return String(e);
  } catch {
    return "[erro sem descrição]";
  }
}

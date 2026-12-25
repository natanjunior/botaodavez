export type Log = {
  info(msg: string, dados?: Record<string, unknown>): void;
  aviso(msg: string, dados?: Record<string, unknown>): void;
  erro(msg: string, dados?: Record<string, unknown>): void;
};

const SEGREDOS = new Set([
  "token",
  "jwt",
  "segredo",
  "identidade",
  "authorization",
  "senha",
  "segredoTelao",
]);

const omitir = (chave: string, valor: unknown) => (SEGREDOS.has(chave) ? "[omitido]" : valor);

export function criarLog(
  saida: (linha: string) => void = (linha) => process.stdout.write(`${linha}\n`),
): Log {
  const escrever = (nivel: string) => (msg: string, dados?: Record<string, unknown>) =>
    saida(JSON.stringify({ nivel, msg, dados }, omitir));
  return { info: escrever("info"), aviso: escrever("aviso"), erro: escrever("erro") };
}

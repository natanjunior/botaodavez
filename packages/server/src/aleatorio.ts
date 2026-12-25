/** Substitui o Math.random: valor em [0,1) vindo do gerador criptográfico. */
export function aleatorioSeguro(): number {
  const [n = 0] = crypto.getRandomValues(new Uint32Array(1));
  return n / 2 ** 32;
}

/** 16 bytes em base64url: 22 caracteres. */
export function novoSegredo(): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString("base64url");
}

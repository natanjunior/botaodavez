import { TOKEN_VALIDO } from "@bdv/domain";
import { armazenamentoSeguro } from "../aparelho/armazenamento.ts";

/** Onde o token do jogador mora no aparelho. Nunca vai para log nem para URL. */
const CHAVE = "bdv:token";

/** 16 bytes aleatórios em base64url sem `=`: 22 caracteres. */
function gerarToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const base64 = btoa(String.fromCharCode(...bytes));
  return base64.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

/** O token deste aparelho; gera e guarda um se não houver (ou se o guardado não valer). */
export function lerToken(armazenamento: Storage = armazenamentoSeguro()): string {
  const guardado = armazenamento.getItem(CHAVE);
  if (guardado !== null && TOKEN_VALIDO.test(guardado)) return guardado;
  return trocarToken(armazenamento);
}

/** Troca o token deste aparelho por um novo (RN-65). */
export function trocarToken(armazenamento: Storage = armazenamentoSeguro()): string {
  const token = gerarToken();
  armazenamento.setItem(CHAVE, token);
  return token;
}

import { exigirSorteio } from "./consultas.ts";

/** Sem 0, O, 1, I e L, que se confundem na hora de digitar. */
export const ALFABETO_CODIGO = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const TAMANHO_CODIGO = 5;

const CODIGO_VALIDO = new RegExp(`^[${ALFABETO_CODIGO}]{${TAMANHO_CODIGO}}$`);

/** `aleatorio` devolve um número em [0,1); fora disso lança `Error`. */
export function gerarCodigo(aleatorio: () => number): string {
  return Array.from({ length: TAMANHO_CODIGO }, () =>
    ALFABETO_CODIGO.charAt(
      Math.floor(exigirSorteio(aleatorio(), "aleatorio()") * ALFABETO_CODIGO.length),
    ),
  ).join("");
}

export function normalizarCodigo(entrada: string): string | null {
  const codigo = entrada.replace(/\s+/g, "").toUpperCase();
  return CODIGO_VALIDO.test(codigo) ? codigo : null;
}

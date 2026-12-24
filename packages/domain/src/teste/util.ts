/** Aleatório falso: devolve os valores da lista, um por chamada. */
export function sequencia(valores: readonly number[]): () => number {
  let proximo = 0;
  return () => {
    const valor = valores[proximo];
    if (valor === undefined) throw new Error("A sequência de valores acabou.");
    proximo += 1;
    return valor;
  };
}

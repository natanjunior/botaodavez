/** Formatos dos textos da mesa e da lista de jogos (spec E5). */

function doisDigitos(n: number): string {
  return String(n).padStart(2, "0");
}

/** No fuso do navegador (D-77): "às 21:40" no mesmo dia; "em 24/12 às 21:40" em outro. */
export function vistoPorUltimo(ms: number, agora: number): string {
  const quando = new Date(ms);
  const hoje = new Date(agora);
  const hora = `${doisDigitos(quando.getHours())}:${doisDigitos(quando.getMinutes())}`;
  const mesmoDia =
    quando.getFullYear() === hoje.getFullYear() &&
    quando.getMonth() === hoje.getMonth() &&
    quando.getDate() === hoje.getDate();
  if (mesmoDia) return `visto por último às ${hora}`;
  const dia = `${doisDigitos(quando.getDate())}/${doisDigitos(quando.getMonth() + 1)}`;
  return `visto por último em ${dia} às ${hora}`;
}

/** "Nenhuma rodada" · "1 rodada" · "12 rodadas". */
export function rodadasDoJogo(n: number): string {
  if (n === 0) return "Nenhuma rodada";
  return n === 1 ? "1 rodada" : `${n} rodadas`;
}

/** "Ana" · "Ana e Pedro" · "Ana, Pedro e Bia". */
export function juntarNomes(nomes: readonly string[]): string {
  if (nomes.length <= 1) return nomes[0] ?? "";
  return `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}`;
}

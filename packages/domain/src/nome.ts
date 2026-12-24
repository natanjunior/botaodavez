export const LIMITE_NOME_JOGADOR = 20;
export const LIMITE_NOME_JOGO = 40;
/** Em unidades UTF-16, sobre o texto como chegou. */
export const LIMITE_BRUTO_NOME = 400;

// Ficam o ZWJ, os seletores de variação e as tags, que montam emojis (família, bandeiras).
const INVISIVEL_FORA_DE_EMOJI =
  /(?![\u200D\uFE0E\uFE0F\u{E0020}-\u{E007F}])\p{Default_Ignorable_Code_Point}/gu;
const VISIVEL = /[\p{L}\p{N}\p{S}\p{Extended_Pictographic}]/u;

let segmentador: Intl.Segmenter | undefined;

export function contarGrafemas(texto: string): number {
  // O Firefox só ganhou Intl.Segmenter no 125, e o mínimo da D-45 é o 120.
  // Sem ele contamos code points; quem decide é o servidor, que sempre tem.
  if (typeof Intl.Segmenter !== "function") return [...texto].length;
  segmentador ??= new Intl.Segmenter("pt-BR", { granularity: "grapheme" });
  return [...segmentador.segment(texto)].length;
}

export function normalizarNome(
  entrada: string,
  limite: number = LIMITE_NOME_JOGADOR,
): string | null {
  // Teto antes de tudo: um grafema aceita qualquer quantidade de ZWJ e acentos.
  if (entrada.length > LIMITE_BRUTO_NOME) return null;
  const nome = entrada
    .normalize("NFC")
    // Antes de tirar os Cc, para tab e quebra de linha separarem palavras.
    .replace(/\s+/g, " ")
    .replace(/\p{Cc}/gu, "")
    .replace(INVISIVEL_FORA_DE_EMOJI, "")
    .replace(/\s+/g, " ")
    .trim()
    // De novo: o que saiu podia estar entre a letra e o acento.
    .normalize("NFC");
  if (!VISIVEL.test(nome)) return null;
  return contarGrafemas(nome) <= limite ? nome : null;
}

/** Forma de comparar nomes, para saber se um já está em uso. */
export function chaveNome(nome: string): string {
  return (
    nome
      .normalize("NFKC")
      .replace(/\p{Default_Ignorable_Code_Point}/gu, "")
      // De novo: o que saiu podia estar entre a letra e o acento.
      .normalize("NFKC")
      .toLocaleLowerCase("pt-BR")
  );
}

/** O fuso é parâmetro porque o servidor roda em UTC. */
export function nomePadraoJogo(agora: number, fusoHorario: string = "America/Sao_Paulo"): string {
  const dia = new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    timeZone: fusoHorario,
  }).format(agora);
  return `Jogo de ${dia}`;
}

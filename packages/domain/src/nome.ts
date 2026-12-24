export const LIMITE_NOME_JOGADOR = 20;
export const LIMITE_NOME_JOGO = 40;
/** Em unidades UTF-16, sobre o texto como chegou. */
export const LIMITE_BRUTO_NOME = 400;

// Ficam o ZWJ, os seletores de variação e as tags, que montam emojis (família, bandeiras).
const INVISIVEL_FORA_DE_EMOJI =
  /(?![\u200D\uFE0E\uFE0F\u{E0020}-\u{E007F}])\p{Default_Ignorable_Code_Point}/gu;
// Espaços e glifos vazios (braille em branco e os preenchimentos do hangul).
const BRANCO = /[\s\u2800\u3164\u115F\u1160\uFFA0]+/gu;
// O que monta emoji, mas sobrou solto. ZWJ precisa de vizinho dos dois lados;
// seletor e tag, de algo antes; tag, só depois da bandeira preta.
const SOLTO_NO_COMECO = /(?<=^| )[\u200D\uFE0E\uFE0F\u{E0020}-\u{E007F}]+/gu;
const ZWJ_NO_FIM = /\u200D[\u200D\uFE0E\uFE0F\u{E0020}-\u{E007F}]*(?= |$)/gu;
const TAG_SEM_BANDEIRA = /(?<![\u{1F3F4}\u{E0020}-\u{E007F}])[\u{E0020}-\u{E007F}]+/gu;
const INVISIVEL_NA_CHAVE =
  /(?![\u115F\u1160\u3164\uFFA0\u{E0020}-\u{E007F}])\p{Default_Ignorable_Code_Point}/gu;
const VISIVEL = /[\p{L}\p{N}\p{S}\p{Extended_Pictographic}]/u;

let segmentador: Intl.Segmenter | undefined;

function aparar(texto: string): string {
  return texto.replace(BRANCO, " ").trim();
}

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
  const limpo = entrada
    .normalize("NFC")
    // Antes de tirar os Cc, para tab e quebra de linha separarem palavras.
    .replace(BRANCO, " ")
    .replace(/\p{Cc}/gu, "")
    .replace(INVISIVEL_FORA_DE_EMOJI, "")
    .replace(TAG_SEM_BANDEIRA, "")
    // De novo: o que saiu podia deixar dois espaços juntos.
    .replace(BRANCO, " ")
    .replace(SOLTO_NO_COMECO, "")
    .replace(ZWJ_NO_FIM, "");
  // Tirar os soltos pode deixar espaço sobrando.
  const nome = aparar(limpo)
    // O que saiu podia estar entre a letra e o acento.
    .normalize("NFC");
  if (!VISIVEL.test(nome)) return null;
  return contarGrafemas(nome) <= limite ? nome : null;
}

/** Forma de comparar nomes, para saber se um já está em uso. */
export function chaveNome(nome: string): string {
  const semInvisivel = nome
    .normalize("NFKC")
    .replace(INVISIVEL_NA_CHAVE, "")
    // De novo: o que saiu podia estar entre a letra e o acento.
    .normalize("NFKC");
  return aparar(semInvisivel).toLocaleLowerCase("pt-BR");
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

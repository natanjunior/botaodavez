export const LIMITE_NOME_JOGADOR = 20;
export const LIMITE_NOME_JOGO = 40;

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
  // Só Cc sai: o ZWJ que une os emojis é Cf.
  const nome = entrada
    .normalize("NFC")
    .replace(/\p{Cc}/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  const tamanho = contarGrafemas(nome);
  return tamanho >= 1 && tamanho <= limite ? nome : null;
}

/** Forma de comparar nomes, para saber se um já está em uso. */
export function chaveNome(nome: string): string {
  return nome.normalize("NFC").toLocaleLowerCase("pt-BR");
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

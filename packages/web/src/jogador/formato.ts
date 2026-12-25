import {
  contarGrafemas,
  LIMITE_BRUTO_NOME,
  LIMITE_NOME_JOGADOR,
  normalizarNome,
  type Retrato,
} from "@bdv/domain";
import { NOME_INVALIDO, NOME_LONGO, NOME_VAZIO } from "./textos.ts";

/** `312` → `"0,312"`; sem tempo, vazio. */
export function emSegundos(ms: number | null): string {
  return ms === null ? "" : (ms / 1000).toFixed(3).replace(".", ",");
}

/** Os nomes de quem está na rodada, na ordem da escalação. Quem já saiu do jogo fica de fora. */
export function nomesDosEscalados(r: Extract<Retrato, { tipo: "jogo" }>): string {
  const nomes = new Map(r.jogadores.map((j) => [j.participacaoId, j.nome]));
  return (r.rodada?.escalados ?? []).flatMap((id) => nomes.get(id) ?? []).join(" × ");
}

/** Por que o nome não vale, ou `null` se vale. A mesma regra na entrada e no trocar nome. */
export function motivoDoNome(digitado: string): string | null {
  if (digitado.trim() === "") return NOME_VAZIO;
  const nome = normalizarNome(digitado, LIMITE_BRUTO_NOME);
  if (nome === null) return NOME_INVALIDO;
  return contarGrafemas(nome) > LIMITE_NOME_JOGADOR ? NOME_LONGO : null;
}

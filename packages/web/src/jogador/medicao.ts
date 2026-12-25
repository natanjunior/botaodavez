import type { Resposta } from "@bdv/domain";

/** A fase da medição local; `fim` depois da resposta (ou da rodada parada). */
export type FaseLocal = "espera" | "amarelo" | "verde" | "fim";

/**
 * O toque decide pelo carimbo, não só pela fase (spec §6.6). `null` = toque ignorado (fase
 * `espera` ou `fim`). D-60 e RN-19.
 */
export function decidirToque(p: {
  fase: FaseLocal;
  inicioVerde: number | null;
  instante: number;
  limiteVerdeMs: number;
}): Resposta | null {
  if (p.fase === "espera" || p.fase === "fim") return null;
  if (p.fase === "amarelo" || p.inicioVerde === null || p.instante < p.inicioVerde)
    return { tipo: "queimou" };
  const ms = p.instante - p.inicioVerde;
  if (ms > p.limiteVerdeMs) return { tipo: "naoApertou" };
  // já cai em [0, limiteVerdeMs]: sem limite inferior (D-60)
  return { tipo: "tempo", ms: Math.round(ms) };
}

/** O que falta do amarelo, contado da chegada do retrato: `max(0, duracaoAmareloMs − (agora − chegada))`. */
export function restanteDoAmarelo(p: {
  duracaoAmareloMs: number;
  chegada: number;
  agora: number;
}): number {
  return Math.max(0, p.duracaoAmareloMs - (p.agora - p.chegada));
}

/** Volta da página oculta (D-58): `null` se a fase não é amarelo nem verde. */
export function decidirVolta(p: {
  fase: FaseLocal;
  ocultaNoVerde: boolean;
  chegada: number;
  duracaoAmareloMs: number;
  agora: number;
}): "continua" | "naoApertou" | null {
  if (p.fase !== "amarelo" && p.fase !== "verde") return null;
  if (p.ocultaNoVerde || p.agora - p.chegada >= p.duracaoAmareloMs) return "naoApertou";
  return "continua";
}

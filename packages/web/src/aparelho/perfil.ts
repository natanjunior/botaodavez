import type { DadosAvatar } from "@bdv/domain";
import { armazenamentoSeguro } from "./armazenamento.ts";

/** Onde o nome e o avatar lembrados moram no aparelho (RN-61). */
const CHAVE = "bdv:perfil";

export type Perfil = { nome: string; avatar: DadosAvatar };

/** O guardado pode ser de outra versão, ou ter sido mexido à mão: só vale com a forma exata. */
function ehPerfil(valor: unknown): valor is Perfil {
  if (typeof valor !== "object" || valor === null) return false;
  const { nome, avatar } = valor as Record<string, unknown>;
  if (typeof nome !== "string" || typeof avatar !== "object" || avatar === null) return false;
  const { estilo, semente } = avatar as Record<string, unknown>;
  return typeof estilo === "string" && typeof semente === "string";
}

/** O perfil deste aparelho, ou `null` se não há um que valha. */
export function lerPerfil(armazenamento: Storage = armazenamentoSeguro()): Perfil | null {
  const guardado = armazenamento.getItem(CHAVE);
  if (guardado === null) return null;
  try {
    const valor: unknown = JSON.parse(guardado);
    return ehPerfil(valor) ? valor : null;
  } catch {
    return null;
  }
}

export function guardarPerfil(
  perfil: Perfil,
  armazenamento: Storage = armazenamentoSeguro(),
): void {
  armazenamento.setItem(CHAVE, JSON.stringify(perfil));
}

export function apagarPerfil(armazenamento: Storage = armazenamentoSeguro()): void {
  armazenamento.removeItem(CHAVE);
}

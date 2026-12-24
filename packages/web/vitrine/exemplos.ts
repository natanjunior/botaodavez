import type { ItemLista } from "@/componentes/DisplayLista";

/** Quem vence aparece sorrindo: a semente "Ana" desenha um emoji chorando. */
const SEMENTES: Record<string, string> = { Ana: "Carol", Carol: "Ana" };
export const avatarDe = (nome: string) => ({
  estilo: "fun-emoji",
  semente: SEMENTES[nome] ?? nome,
});

export function jogador(
  nome: string,
  resto: Omit<ItemLista, "id" | "nome" | "avatar"> = {},
): ItemLista {
  return { id: nome, nome, avatar: avatarDe(nome), ...resto };
}

export const NOMES = [
  "Ana",
  "Vó Maria",
  "Pedro",
  "Tia Lúcia",
  "João",
  "Bia",
  "Vô Antônio",
  "Carol",
  "Lucas",
  "Tio Beto",
  "Duda",
  "Rafa",
  "Helena",
  "Gui",
  "Sofia",
  "Miguel",
  "Laura",
  "Davi",
  "Clara",
];
export const rivais = (quantos: number) =>
  NOMES.slice(0, quantos).map((nome, i) =>
    jogador(nome, { sinal: i % 3 === 0 ? "apertou" : "aguardando" }),
  );

export const RANKING: readonly ItemLista[] = [
  jogador("Vó Maria", { posicao: "1º", valor: "12", destaque: true }),
  jogador("Ana", { posicao: "2º", valor: "9" }),
  jogador("Pedro", { posicao: "3º", valor: "4" }),
];

export const ESTILO_AVATAR = "fun-emoji";

/** A grade de sugestões da escolha de avatar. */
export const SEMENTES_SUGERIDAS = [
  "Pipoca",
  "Paçoca",
  "Jujuba",
  "Brigadeiro",
  "Cocada",
  "Rabanada",
  "Panetone",
  "Quindim",
  "Pudim",
  "Canjica",
  "Beijinho",
] as const;

/**
 * Semente nova para o avatar. Com `getRandomValues`, que existe também fora de contexto seguro
 * (o celular abrindo o `dev` por http na rede local), e não com `randomUUID`.
 */
export function sortearSemente(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, (byte) => byte.toString(36)).join("");
}

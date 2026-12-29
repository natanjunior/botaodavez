import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Junta as classes dos componentes de base (shadcn/ui): o `clsx` tira as falsas e o `twMerge`
 * deixa a última de cada utilitário do Tailwind que briga com outra (`p-2` e `p-4` dá `p-4`).
 * Só os componentes da mesa e do painel o usam: nunca entra no pacote inicial do celular.
 */
export function cn(...entradas: ClassValue[]): string {
  return twMerge(clsx(entradas));
}

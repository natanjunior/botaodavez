import { vi } from "vitest";

/**
 * O jsdom responde às consultas de largura com a janela de 1024 px, que fica no limite de 64rem
 * (o modo estreito da mesa). Os testes da mesa no modo largo trocam o `matchMedia` por um que
 * nunca casa; o `vi.restoreAllMocks` (ou o fim do arquivo) desfaz.
 */
export function mesaLarga(): void {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (consulta: string) =>
      ({
        matches: false,
        media: consulta,
        onchange: null,
        addEventListener: () => {},
        removeEventListener: () => {},
        addListener: () => {},
        removeListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList,
  );
}

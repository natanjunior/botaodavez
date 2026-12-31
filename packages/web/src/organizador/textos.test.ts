import { describe, expect, it } from "vitest";
import { consequenciaDeApagar, detalheDoJogo } from "./textos.ts";

describe("textos da mesa", () => {
  it("detalheDoJogo com o código e as rodadas", () => {
    const jogo = { codigo: "K7M4Q", nome: "Natal", encerrado: true, criadoEm: 1 };
    expect(detalheDoJogo({ ...jogo, rodadas: 5 })).toBe("K7M4Q · 5 rodadas");
    expect(detalheDoJogo({ ...jogo, rodadas: 1 })).toBe("K7M4Q · 1 rodada");
    expect(detalheDoJogo({ ...jogo, rodadas: 0 })).toBe("K7M4Q · 0 rodadas");
  });

  it("apagar diz o texto da main", () => {
    expect(consequenciaDeApagar(0)).toBe("Esse jogo ainda não tem rodadas. Ele some para sempre.");
    expect(consequenciaDeApagar(1)).toBe("Isso apaga a única rodada para sempre.");
    expect(consequenciaDeApagar(40)).toBe("Isso apaga as 40 rodadas para sempre.");
  });
});

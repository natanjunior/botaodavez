import { describe, expect, it } from "vitest";
import { consequenciaDeApagar, detalheDoJogo, escalacaoOffline } from "./textos.ts";

describe("textos da mesa", () => {
  it("detalheDoJogo com o código e as rodadas", () => {
    const jogo = { codigo: "K7M4Q", nome: "Natal", encerrado: true, criadoEm: 1 };
    expect(detalheDoJogo({ ...jogo, rodadas: 5 })).toBe("K7M4Q · 5 rodadas");
    expect(detalheDoJogo({ ...jogo, rodadas: 1 })).toBe("K7M4Q · 1 rodada");
    expect(detalheDoJogo({ ...jogo, rodadas: 0 })).toBe("K7M4Q · 0 rodadas");
  });

  it("escalacaoOffline com um, dois e três nomes", () => {
    expect(escalacaoOffline(["Natan"])).toBe(
      "Natan está offline. Espere a volta ou troque os jogadores.",
    );
    expect(escalacaoOffline(["Natan", "Fer"])).toBe(
      "Natan e Fer estão offline. Espere eles voltarem ou troque os jogadores.",
    );
    expect(escalacaoOffline(["Natan", "Fer", "Ana"])).toBe(
      "Natan, Fer e Ana estão offline. Espere eles voltarem ou troque os jogadores.",
    );
  });

  it("apagar diz o texto da main", () => {
    expect(consequenciaDeApagar(0)).toBe("Esse jogo ainda não tem rodadas. Ele some para sempre.");
    expect(consequenciaDeApagar(1)).toBe("Isso apaga a única rodada para sempre.");
    expect(consequenciaDeApagar(40)).toBe("Isso apaga as 40 rodadas para sempre.");
  });
});

import { describe, expect, it } from "vitest";
import { consequenciaDeApagar, escalacaoOffline, escalarNome, estadoDoJogo } from "./textos.ts";

describe("textos da mesa", () => {
  it("estadoDoJogo no singular, no plural e encerrado", () => {
    expect(estadoDoJogo({ encerrado: false, rodadas: 5 })).toBe("aberto · 5 rodadas");
    expect(estadoDoJogo({ encerrado: false, rodadas: 1 })).toBe("aberto · 1 rodada");
    expect(estadoDoJogo({ encerrado: false, rodadas: 0 })).toBe("aberto · 0 rodadas");
    expect(estadoDoJogo({ encerrado: true, rodadas: 5 })).toBe("encerrado");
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

  it("escalarNome põe o nome depois de ESCALAR", () => {
    expect(escalarNome("Ana")).toBe("ESCALAR Ana");
  });

  it("apagar não promete para sempre", () => {
    for (const n of [0, 1, 40]) expect(consequenciaDeApagar(n)).not.toMatch(/para sempre/);
    expect(consequenciaDeApagar(40)).toBe(
      "O jogo e as 40 rodadas saem da sua lista. Não dá para desfazer.",
    );
  });
});

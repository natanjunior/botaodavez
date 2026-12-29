import { criarJogo, projetar, type Retrato, type RodadaVisivel } from "@bdv/domain";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { esquecerMemorias, memoriaDe } from "../jogador/memoriaDaPagina.ts";
import { PAUSA_REVELACAO_MS } from "../jogador/useRevelacao.ts";
import { TelaoRevelacao } from "./TelaoRevelacao.tsx";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

const RODADA: RodadaVisivel = {
  id: "r1",
  numero: 1,
  estado: "fechada",
  duracaoAmareloMs: 1500,
  escalados: [],
  respondeu: [],
  respostas: {},
  resultado: null,
  desempateDe: null,
};

function retrato(): RetratoJogo {
  const r = projetar(criarJogo({ codigo: "K7M4Q", nome: "Natal 2026" }), { tipo: "telao" });
  if (r.tipo !== "jogo") throw new Error(r.tipo);
  return { ...r, rodada: RODADA };
}

beforeEach(() => {
  esquecerMemorias();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
});

afterEach(() => {
  vi.useRealTimers();
  esquecerMemorias();
});

test("aoMudarPausa avisa o começo e o fim da pausa", () => {
  const aoMudarPausa = vi.fn();
  const props = {
    retrato: retrato(),
    rodadaId: "r1",
    memoria: memoriaDe("telao:K7M4Q"),
    aoComecar: () => {},
    aoVitoria: () => {},
    aoMudarPausa,
  };
  const { unmount } = render(<TelaoRevelacao {...props} comPausa />);
  expect(aoMudarPausa.mock.calls).toEqual([[true]]);
  act(() => {
    vi.advanceTimersByTime(PAUSA_REVELACAO_MS);
  });
  expect(aoMudarPausa.mock.calls).toEqual([[true], [false]]);
  unmount();
  // ao desmontar, de novo `false`: o telão nunca fica preso em "revelando"
  expect(aoMudarPausa.mock.calls.at(-1)).toEqual([false]);
});

test("sem pausa, aoMudarPausa só diz que não está em pausa", () => {
  const aoMudarPausa = vi.fn();
  render(
    <TelaoRevelacao
      retrato={retrato()}
      rodadaId="r1"
      comPausa={false}
      memoria={memoriaDe("telao:K7M4Q")}
      aoComecar={() => {}}
      aoVitoria={() => {}}
      aoMudarPausa={aoMudarPausa}
    />,
  );
  expect(aoMudarPausa.mock.calls).toEqual([[false]]);
});

test("J-13 · sem vencedor: E O RESULTADO É…", () => {
  const props = {
    rodadaId: "r1",
    memoria: memoriaDe("telao:K7M4Q"),
    aoComecar: () => {},
    aoVitoria: () => {},
    aoMudarPausa: () => {},
  };
  const semNinguem: RetratoJogo = {
    ...retrato(),
    rodada: { ...RODADA, resultado: { tipo: "ninguem", vencedores: [], ordem: [], empate: null } },
  };
  const { container, unmount } = render(
    <TelaoRevelacao {...props} retrato={semNinguem} comPausa />,
  );
  expect(container.textContent).toContain("E O RESULTADO É…");
  expect(container.textContent).not.toContain("E O VENCEDOR É…");
  unmount();
  esquecerMemorias();
  const comVencedor: RetratoJogo = {
    ...retrato(),
    rodada: {
      ...RODADA,
      resultado: { tipo: "vencedor", vencedores: ["a"], ordem: [], empate: null },
    },
  };
  const outro = render(
    <TelaoRevelacao {...props} memoria={memoriaDe("telao:K7M4Q")} retrato={comVencedor} comPausa />,
  );
  expect(outro.container.textContent).toContain("E O VENCEDOR É…");
});

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ItemOrdemVisivel, Retrato, RodadaVisivel } from "@bdv/domain";
import { act, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Sonda } from "../aparelho/sonda.ts";
import { CardRodada } from "./CardRodada.tsx";
import type { TelaDoCard } from "./displayDoMomento.ts";
import { esquecerMemorias, memoriaDe } from "./memoriaDaPagina.ts";
import { PAUSA_REVELACAO_MS } from "./useRevelacao.ts";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

const CODIGO = "K7M4Q";
const AMARELO_MS = 1500;

function jogador(id: string, nome: string) {
  return {
    participacaoId: id,
    nome,
    avatar: { estilo: "fun-emoji" as const, semente: nome },
    presenca: "online" as const,
    vistoPorUltimo: null,
  };
}

function item(
  participacaoId: string,
  nome: string,
  posicao: number | null,
  situacao: ItemOrdemVisivel["situacao"],
  ms: number | null = null,
): ItemOrdemVisivel {
  return {
    participacaoId,
    nome,
    avatar: { estilo: "fun-emoji", semente: nome },
    posicao,
    situacao,
    ms,
  };
}

function rodada(parcial: Partial<RodadaVisivel> = {}): RodadaVisivel {
  return {
    id: "r1",
    numero: 3,
    estado: "emAndamento",
    duracaoAmareloMs: AMARELO_MS,
    escalados: ["ana", "maria"],
    respondeu: [],
    respostas: {},
    resultado: null,
    desempateDe: null,
    ...parcial,
  };
}

function retrato(parcial: Partial<RetratoJogo> = {}): RetratoJogo {
  return {
    tipo: "jogo",
    codigo: CODIGO,
    nomeJogo: "Natal 2026",
    publico: "jogador",
    eu: "ana",
    jogadores: [jogador("ana", "Ana"), jogador("maria", "Vó Maria"), jogador("pedro", "Pedro")],
    pedidos: [],
    escalacao: [],
    bloqueioJogar: null,
    empate: null,
    rodada: null,
    ultimosVencedores: [],
    placar: [],
    ...parcial,
  };
}

/** CEN-43: Ana 0,312, Vó Maria 0,540 (só ela vê o próprio tempo). */
function fechada(eu: "ana" | "maria"): RodadaVisivel {
  return rodada({
    estado: "fechada",
    respondeu: ["ana", "maria"],
    resultado: {
      tipo: "vencedor",
      vencedores: ["ana"],
      ordem: [
        item("ana", "Ana", 1, "tempo", 312),
        item("maria", "Vó Maria", 2, "tempo", eu === "maria" ? 540 : null),
      ],
      empate: null,
    },
  });
}

const SALA: TelaDoCard = { tipo: "sala" };
const ESCALADO: TelaDoCard = { tipo: "escalado" };
const RODADA: TelaDoCard = { tipo: "rodada", rodadaId: "r1", foraDesta: false };
const RESULTADO: TelaDoCard = {
  tipo: "resultado",
  rodadaId: "r1",
  revelar: true,
  escaladoParaProxima: false,
};

function montar(tela: TelaDoCard, r: RetratoJogo, confeteExtra = 0) {
  const enviar = vi.fn(() => true);
  const tocar = vi.fn();
  const elemento = (t: TelaDoCard, rr: RetratoJogo, c: number) => (
    <CardRodada
      codigo={CODIGO}
      tela={t}
      retrato={rr}
      jogo={{ enviar, ultimaRecusa: null, conexaoN: 1 }}
      tocar={tocar}
      confeteExtra={c}
    />
  );
  const montado = render(elemento(tela, r, confeteExtra));
  return {
    ...montado,
    enviar,
    tocar,
    trocar(t: TelaDoCard, rr: RetratoJogo, c = confeteExtra) {
      montado.rerender(elemento(t, rr, c));
    },
  };
}

/** A rodada vista em andamento: a chegada que o `aoRetrato` grava antes do render. */
function chegou(id = "r1") {
  memoriaDe(CODIGO).chegadaDaRodada.set(id, performance.now());
  memoriaDe(CODIGO).vistasEmAndamento.set(id, 1);
}

const botao = () => document.querySelector<HTMLButtonElement>("button.botao-rodada");
const textoDoBotao = () => botao()?.querySelector(".botao-rodada-texto")?.textContent ?? null;
const titulo = () => document.querySelector("h2");
const display = () => document.querySelector(".card-rodada-display");

function avancar(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function ateOVerde() {
  avancar(AMARELO_MS);
  act(() => {
    vi.advanceTimersToNextFrame();
  });
}

/** Um `pointerdown` com o carimbo `instante`, na base do `performance.now()`. */
function apertar(instante: number) {
  const el = botao();
  if (el === null) throw new Error("sem botão");
  const evento = createEvent.pointerDown(el, { button: 0 });
  Object.defineProperty(evento, "timeStamp", { value: instante });
  fireEvent(el, evento);
}

let sonda: Sonda;

beforeEach(() => {
  esquecerMemorias();
  vi.useFakeTimers({
    toFake: [
      "setTimeout",
      "clearTimeout",
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "performance",
    ],
  });
  sonda = { sons: [], travaTela: "solta", confetes: 0, respostas: 0 };
  window.__bdvSonda = sonda;
  // o jsdom não desenha em canvas
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => null);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  esquecerMemorias();
  Reflect.deleteProperty(window, "__bdvSonda");
});

test("o nó do botão é o mesmo da sala ao resultado", () => {
  const m = montar(SALA, retrato());
  const no = botao();
  expect(no).not.toBeNull();
  expect(textoDoBotao()).toBe("AGUARDE");

  m.trocar(ESCALADO, retrato({ escalacao: ["ana", "maria"] }));
  expect(textoDoBotao()).toBe("JÁ VAI COMEÇAR");
  expect(botao()).toBe(no);

  chegou();
  m.trocar(RODADA, retrato({ escalacao: ["ana", "maria"], rodada: rodada() }));
  expect(textoDoBotao()).toBe("ESPERA");
  expect(botao()).toBe(no);
  ateOVerde();
  apertar(performance.now() + 312);
  expect(textoDoBotao()).toBe("APERTOU");
  expect(botao()).toBe(no);

  m.trocar(RESULTADO, retrato({ escalacao: ["ana", "maria"], rodada: fechada("ana") }));
  expect(display()?.textContent).toContain("E O VENCEDOR É…");
  expect(botao()).toBe(no);
  avancar(PAUSA_REVELACAO_MS);
  expect(textoDoBotao()).toBe("VOCÊ GANHOU!");
  expect(botao()).toBe(no);

  m.trocar(SALA, retrato({ escalacao: ["ana", "maria"], rodada: fechada("ana") }));
  expect(textoDoBotao()).toBe("AGUARDE");
  expect(botao()).toBe(no);
});

test("J-05 · o botão não remonta quando o amarelo começa", () => {
  const m = montar(ESCALADO, retrato({ escalacao: ["ana", "maria"] }));
  const no = botao();
  chegou();
  m.trocar(RODADA, retrato({ escalacao: ["ana", "maria"], rodada: rodada() }));
  expect(botao()?.className).toContain("botao-rodada-amarelo");
  expect(botao()).toBe(no);
  ateOVerde();
  expect(botao()?.className).toContain("botao-rodada-verde");
  expect(botao()).toBe(no);
});

test("ao ser escalado, o foco vai ao botão", () => {
  const focus = vi.spyOn(HTMLElement.prototype, "focus");
  const m = montar(SALA, retrato());
  expect(focus).not.toHaveBeenCalled();
  m.trocar(ESCALADO, retrato({ escalacao: ["ana", "maria"] }));
  expect(focus).toHaveBeenCalledOnce();
  expect(document.activeElement).toBe(botao());

  // a rodada começa: o foco volta ao botão (o que o `ModuloRodada` fazia)
  botao()?.blur();
  chegou();
  m.trocar(RODADA, retrato({ escalacao: ["ana", "maria"], rodada: rodada() }));
  expect(focus).toHaveBeenCalledTimes(2);
  expect(document.activeElement).toBe(botao());
});

test("no verde, o toque manda responder com o tempo medido", () => {
  chegou();
  const { enviar } = montar(RODADA, retrato({ escalacao: ["ana", "maria"], rodada: rodada() }));
  expect(screen.getByRole("button", { name: "ESPERA" })).toBeDefined();
  ateOVerde();
  expect(screen.getByRole("button", { name: "JÁ!" })).toBeDefined();
  apertar(performance.now() + 312);
  expect(screen.getByRole("button", { name: "APERTOU" })).toBeDefined();
  expect(enviar).toHaveBeenCalledExactlyOnceWith({
    tipo: "responder",
    rodadaId: "r1",
    resposta: { tipo: "tempo", ms: 312 },
  });
  // o display é o confronto, e o MEU TEMPO da main embaixo
  expect(display()?.textContent).toContain("Ana × Vó Maria vão disputar");
  expect(screen.getByRole("img", { name: "MEU TEMPO: 0,312" })).toBeDefined();
});

test("revelação mostra E O VENCEDOR É… e depois o resultado, com som e confete uma vez", () => {
  chegou();
  const ana = montar(RESULTADO, retrato({ escalacao: ["ana", "maria"], rodada: fechada("ana") }));
  expect(display()?.textContent).toContain("E O VENCEDOR É…");
  expect(screen.queryByRole("list", { name: "ORDEM DE CHEGADA" })).toBeNull();
  // na pausa, o meu estado de resposta
  expect(textoDoBotao()).toBe("APERTOU");

  avancar(PAUSA_REVELACAO_MS - 1);
  expect(display()?.textContent).toContain("E O VENCEDOR É…");
  expect(ana.tocar).not.toHaveBeenCalled();
  expect(sonda.confetes).toBe(0);

  avancar(1);
  expect(display()?.textContent).not.toContain("E O VENCEDOR É…");
  expect(textoDoBotao()).toBe("VOCÊ GANHOU!");
  // N14: quem ganhou não vê "ANA VENCEU!" nem o MEU TEMPO
  expect(display()?.textContent).not.toContain("VENCEU!");
  expect(screen.queryByText("MEU TEMPO")).toBeNull();
  expect(screen.getByRole("list", { name: "ORDEM DE CHEGADA" })).toBeDefined();
  expect(ana.tocar).toHaveBeenCalledExactlyOnceWith("ganhou");
  expect(sonda.confetes).toBe(1);

  // um retrato novo depois da revelação não repete nada
  ana.trocar(RESULTADO, retrato({ escalacao: ["ana", "maria"], rodada: fechada("ana") }));
  avancar(PAUSA_REVELACAO_MS * 2);
  expect(ana.tocar).toHaveBeenCalledTimes(1);
  expect(sonda.confetes).toBe(1);
  ana.unmount();

  // quem perdeu: o painel do vencedor, o MEU TEMPO e o PERDEU · 2º, sem som
  esquecerMemorias();
  chegou();
  const maria = montar(
    RESULTADO,
    retrato({ eu: "maria", escalacao: ["ana", "maria"], rodada: fechada("maria") }),
  );
  avancar(PAUSA_REVELACAO_MS);
  expect(display()?.querySelector(".mensagem-titulo")?.textContent).toBe("ANA VENCEU!");
  expect(screen.getByRole("img", { name: "MEU TEMPO: 0,540" })).toBeDefined();
  expect(textoDoBotao()).toBe("PERDEU · 2º");
  expect(maria.tocar).not.toHaveBeenCalled();
});

test("nome de 20 letras e 9 escalados não mudam a altura do título nem do display acima do botão", () => {
  const ids = Array.from({ length: 9 }, (_, i) => `j${i}`);
  const nomes = ids.map((_id, i) => `${"Maximiliano".padEnd(19, "x")}${i}`);
  expect(nomes.every((n) => n.length === 20)).toBe(true);
  chegou();
  montar(
    RODADA,
    retrato({
      eu: "j0",
      jogadores: ids.map((id, i) => jogador(id, nomes[i] ?? "")),
      escalacao: ids,
      rodada: rodada({ escalados: ids }),
    }),
  );
  // o título é só RODADA 3, e logo depois dele vem o botão: nada no meio
  expect(titulo()?.textContent).toBe("RODADA 3");
  expect(titulo()?.nextElementSibling?.className).toBe("botao-rodada-caixa");
  expect(titulo()?.className).toContain("card-rodada-titulo");
  // os nomes caem no display, embaixo
  expect(display()?.textContent).toContain("e mais 7 vão disputar");

  // o título em uma linha, com reticências (o jsdom não aplica o CSS importado)
  const css = readFileSync(join(import.meta.dirname, "CardRodada.css"), "utf8");
  const regra = css.match(/\.card-rodada-titulo\s*\{([^}]*)\}/)?.[1] ?? "";
  expect(regra).toMatch(/white-space:\s*nowrap/);
  expect(regra).toMatch(/text-overflow:\s*ellipsis/);
  expect(regra).toMatch(/overflow:\s*hidden/);
  // o botão do card mede min(100%, 50svh, 420px)
  expect(css).toMatch(/\.botao-rodada-caixa\s*\{[^}]*width:\s*min\(100%,\s*50svh,\s*420px\)/);
});

test("o display fica depois do botão no DOM em todos os momentos", () => {
  const momentos: [TelaDoCard, RetratoJogo][] = [
    [SALA, retrato()],
    [SALA, retrato({ escalacao: ["ana", "maria"] })],
    [ESCALADO, retrato({ escalacao: ["ana", "maria"] })],
    [RODADA, retrato({ escalacao: ["ana", "maria"], rodada: rodada() })],
    [
      { tipo: "rodada", rodadaId: "r1", foraDesta: true },
      retrato({ escalacao: ["ana", "maria"], rodada: rodada() }),
    ],
    [
      { tipo: "espectador", rodadaId: "r1" },
      retrato({ eu: "pedro", escalacao: ["ana", "maria"], rodada: rodada() }),
    ],
    [RESULTADO, retrato({ escalacao: ["ana", "maria"], rodada: fechada("ana") })],
    [
      { tipo: "parada", rodadaId: "r1" },
      retrato({
        escalacao: ["ana", "maria"],
        rodada: rodada({ estado: "parada", resultado: null }),
      }),
    ],
  ];
  chegou();
  const [primeiro, ...resto] = momentos;
  if (primeiro === undefined) throw new Error("sem momentos");
  const m = montar(...primeiro);
  const conferir = () => {
    const b = botao();
    const d = display();
    expect(b).not.toBeNull();
    expect(d).not.toBeNull();
    if (b === null || d === null) return;
    expect(b.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(d.childElementCount).toBeGreaterThan(0);
  };
  conferir();
  for (const [t, r] of resto) {
    m.trocar(t, r);
    avancar(PAUSA_REVELACAO_MS);
    conferir();
  }
});

test("escalado para a próxima: o aviso é o primeiro item do display, acima do painel", () => {
  chegou();
  montar(
    { ...RESULTADO, revelar: false, escaladoParaProxima: true },
    retrato({ escalacao: ["ana", "maria"], rodada: fechada("ana") }),
  );
  const primeiro = display()?.firstElementChild;
  expect(primeiro?.textContent).toContain("Você foi escalado para a próxima");
  expect(primeiro?.querySelector(".mensagem-titulo")).toBeNull();
});

test("recarregou depois de apertar não mostra fora desta rodada", () => {
  // página recém-aberta (foraDesta), mas o servidor já tem a minha resposta: APERTOU com ele (§6.6)
  chegou();
  montar(
    { tipo: "rodada", rodadaId: "r1", foraDesta: true },
    retrato({
      escalacao: ["ana", "maria"],
      rodada: rodada({ respondeu: ["ana"], respostas: { ana: { tipo: "tempo", ms: 312 } } }),
    }),
  );
  expect(screen.queryByText("Você ficou fora desta rodada")).toBeNull();
  expect(textoDoBotao()).toBe("APERTOU");
});

test("fora desta com o naoApertou da própria página no servidor continua fora desta rodada", () => {
  // a página recém-aberta manda naoApertou (T6) e o servidor projeta de volta: a mensagem fica (CEN-68)
  chegou();
  montar(
    { tipo: "rodada", rodadaId: "r1", foraDesta: true },
    retrato({
      escalacao: ["ana", "maria"],
      rodada: rodada({ respondeu: ["ana"], respostas: { ana: { tipo: "naoApertou" } } }),
    }),
  );
  expect(screen.getByText("Você ficou fora desta rodada")).toBeTruthy();
  expect(textoDoBotao()).toBe("NÃO APERTOU");
});

test("o confronto é uma linha no vidro, sem ícone, e é anunciado", () => {
  const m = montar(SALA, retrato({ escalacao: ["ana", "maria"] }));
  const conferir = () => {
    const linha = display()?.querySelector(".card-rodada-confronto");
    expect(linha?.textContent).toBe("Ana × Vó Maria vão disputar");
    expect(display()?.querySelector(".mensagem-icone")).toBeNull();
  };
  conferir();
  avancar(100);
  expect(display()?.querySelector('[role="status"]')?.textContent).toBe(
    "Ana × Vó Maria vão disputar.",
  );
  chegou();
  m.trocar(RODADA, retrato({ escalacao: ["ana", "maria"], rodada: rodada() }));
  conferir();
});

test("com um só escalado o card não diz que vão disputar", () => {
  const m = montar(ESCALADO, retrato({ escalacao: ["ana"] }));
  expect(display()?.textContent).toContain("VOCÊ FOI ESCALADO!");
  expect(display()?.textContent).not.toContain("disputar");
  chegou();
  m.trocar(RODADA, retrato({ escalacao: ["ana"], rodada: rodada({ escalados: ["ana"] }) }));
  expect(display()?.textContent).not.toContain("disputar");
  expect(display()?.querySelector(".card-rodada-confronto")).toBeNull();
});

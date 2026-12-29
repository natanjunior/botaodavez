import type { ItemOrdemVisivel, Retrato, RodadaVisivel } from "@bdv/domain";
import { act, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Sonda } from "../aparelho/sonda.ts";
import { ModuloResultado, PAUSA_REVELACAO_MS } from "./ModuloResultado.tsx";
import { esquecerMemorias, memoriaDe } from "./memoriaDaPagina.ts";
import type { Tela } from "./telaDoJogador.ts";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;
type TelaResultado = Extract<Tela, { tipo: "resultado" | "parada" }>;

const CODIGO = "K7M4Q";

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
    estado: "fechada",
    duracaoAmareloMs: 1500,
    escalados: ["ana", "maria", "pedro"],
    respondeu: ["ana", "maria", "pedro"],
    respostas: {},
    resultado: null,
    desempateDe: null,
    ...parcial,
  };
}

function retratoJogo(
  eu: string,
  r: RodadaVisivel,
  parcial: Partial<RetratoJogo> = {},
): RetratoJogo {
  return {
    tipo: "jogo",
    codigo: CODIGO,
    nomeJogo: "Natal 2026",
    publico: "jogador",
    eu,
    jogadores: ["ana", "maria", "pedro", "zeca"].map((id) => ({
      participacaoId: id,
      nome: id,
      avatar: { estilo: "fun-emoji", semente: id },
      presenca: "online" as const,
      vistoPorUltimo: null,
    })),
    pedidos: [],
    escalacao: ["ana", "maria", "pedro"],
    bloqueioJogar: null,
    empate: null,
    rodada: r,
    ultimosVencedores: [],
    placar: [],
    ...parcial,
  };
}

/** CEN-43: Ana 0,312, Vó Maria 0,540, Pedro queimou; cada um vê o tempo do vencedor e o seu. */
function revelacao(eu: "ana" | "maria" | "pedro" | "zeca"): RodadaVisivel {
  return rodada({
    resultado: {
      tipo: "vencedor",
      vencedores: ["ana"],
      ordem: [
        item("ana", "Ana", 1, "tempo", 312),
        item("maria", "Vó Maria", 2, "tempo", eu === "maria" ? 540 : null),
        item("pedro", "Pedro", null, "queimou"),
      ],
      empate: null,
    },
  });
}

function telaResultado(revelar: boolean, escaladoParaProxima = false): TelaResultado {
  return { tipo: "resultado", rodadaId: "r1", revelar, escaladoParaProxima };
}

function montar(p: {
  eu: string;
  rodada: RodadaVisivel;
  tela?: TelaResultado;
  confeteExtra?: number;
}) {
  const tocar = vi.fn();
  const elemento = (r: RetratoJogo, confeteExtra: number) => (
    <ModuloResultado
      codigo={CODIGO}
      retrato={r}
      tela={p.tela ?? telaResultado(true)}
      tocar={tocar}
      confeteExtra={confeteExtra}
    />
  );
  const montado = render(elemento(retratoJogo(p.eu, p.rodada), p.confeteExtra ?? 0));
  return {
    tocar,
    ...montado,
    trocar(r: RetratoJogo, confeteExtra = p.confeteExtra ?? 0) {
      montado.rerender(elemento(r, confeteExtra));
    },
    montarDeNovo() {
      montado.unmount();
      return render(elemento(retratoJogo(p.eu, p.rodada), p.confeteExtra ?? 0));
    },
  };
}

function avancar(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** O título impresso da mensagem (o leitor de tela ouve a mesma frase pela região viva). */
const titulo = () => document.querySelector(".mensagem-titulo")?.textContent ?? null;
const naPausa = () => titulo() === "E O VENCEDOR É…";

/** O texto que se lê: sem o desenho dos segmentos, que é `aria-hidden`. */
function legivel(el: Element): string {
  const copia = el.cloneNode(true) as Element;
  for (const escondido of copia.querySelectorAll("[aria-hidden='true']")) escondido.remove();
  return copia.textContent ?? "";
}
const botao = () => document.querySelector("button.botao-rodada");
const textoDoBotao = () => botao()?.querySelector(".botao-rodada-texto")?.textContent ?? null;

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

test("PAUSA_REVELACAO_MS é 1,5 s", () => {
  expect(PAUSA_REVELACAO_MS).toBe(1500);
});

test("CEN-43 · revelação: pausa de 1,5 s, depois o vencedor com avatar, tempo e confete", () => {
  const { container } = montar({ eu: "maria", rodada: revelacao("maria") });
  expect(naPausa()).toBe(true);
  expect(titulo()).not.toBe("ANA VENCEU!");
  // nada do resultado aparece durante o suspense
  expect(botao()).toBeNull();
  expect(screen.queryByRole("list", { name: "ORDEM DE CHEGADA" })).toBeNull();

  avancar(PAUSA_REVELACAO_MS - 1);
  expect(naPausa()).toBe(true);
  expect(sonda.confetes).toBe(0);

  avancar(1);
  expect(naPausa()).toBe(false);
  expect(titulo()).toBe("ANA VENCEU!");
  const mensagem = container.querySelector(".mensagem-vitoria");
  expect(mensagem?.querySelector(".mensagem-figura .avatar")).not.toBeNull();
  expect(mensagem?.querySelector(".mensagem-valor")?.textContent).toContain("0,312");
  expect(sonda.confetes).toBe(1);
  expect(memoriaDe(CODIGO).reveladas.has("r1")).toBe(true);
  // a Vó Maria perdeu em segundo
  expect(textoDoBotao()).toBe("PERDEU · 2º");
});

test("a pausa encurtada pela sonda vale", () => {
  sonda.pausaRevelacaoMs = 300;
  montar({ eu: "maria", rodada: revelacao("maria") });
  avancar(299);
  expect(naPausa()).toBe(true);
  avancar(1);
  expect(titulo()).toBe("ANA VENCEU!");
});

test("o vencedor ouve ganhou depois da pausa; os outros não", () => {
  const ana = montar({ eu: "ana", rodada: revelacao("ana") });
  avancar(PAUSA_REVELACAO_MS - 1);
  expect(ana.tocar).not.toHaveBeenCalled();
  avancar(1);
  expect(ana.tocar).toHaveBeenCalledExactlyOnceWith("ganhou");
  expect(textoDoBotao()).toBe("VOCÊ GANHOU!");
  ana.unmount();

  esquecerMemorias();
  const maria = montar({ eu: "maria", rodada: revelacao("maria") });
  avancar(PAUSA_REVELACAO_MS);
  expect(titulo()).toBe("ANA VENCEU!");
  expect(maria.tocar).not.toHaveBeenCalled();
});

test("resultado sem revelar aparece direto, sem som nem confete", () => {
  // a mesma página que ficou offline até o fechamento: o retrato da rodada fechada veio em outra conexão
  const { tocar } = montar({ eu: "ana", rodada: revelacao("ana"), tela: telaResultado(false) });
  expect(naPausa()).toBe(false);
  expect(titulo()).toBe("ANA VENCEU!");
  expect(textoDoBotao()).toBe("VOCÊ GANHOU!");
  avancar(PAUSA_REVELACAO_MS * 2);
  expect(tocar).not.toHaveBeenCalled();
  expect(sonda.confetes).toBe(0);
});

test("retrato novo durante a pausa não reinicia a pausa nem toca duas vezes", () => {
  const m = montar({ eu: "ana", rodada: revelacao("ana") });
  avancar(1000);
  // a presença do Pedro mudou: retrato novo, mesmo resultado
  const novo = retratoJogo("ana", revelacao("ana"));
  m.trocar({
    ...novo,
    jogadores: novo.jogadores.map((j) =>
      j.participacaoId === "pedro" ? { ...j, presenca: "offline" } : j,
    ),
  });
  avancar(PAUSA_REVELACAO_MS - 1000 - 1);
  expect(naPausa()).toBe(true);
  avancar(1);
  expect(naPausa()).toBe(false);
  expect(m.tocar).toHaveBeenCalledExactlyOnceWith("ganhou");
  m.trocar(retratoJogo("ana", revelacao("ana")));
  avancar(PAUSA_REVELACAO_MS);
  expect(m.tocar).toHaveBeenCalledOnce();
  expect(sonda.confetes).toBe(1);
});

test("desmontar e montar no meio da pausa continua a pausa e toca uma vez", () => {
  const m = montar({ eu: "ana", rodada: revelacao("ana") });
  avancar(1000);
  const segunda = m.montarDeNovo();
  expect(naPausa()).toBe(true);
  avancar(PAUSA_REVELACAO_MS - 1000 - 1);
  expect(naPausa()).toBe(true);
  avancar(1);
  expect(naPausa()).toBe(false);
  expect(m.tocar).toHaveBeenCalledExactlyOnceWith("ganhou");
  expect(sonda.confetes).toBe(1);

  // depois de revelada, montar de novo mostra direto, sem tocar de novo
  segunda.unmount();
  m.montarDeNovo();
  expect(naPausa()).toBe(false);
  avancar(PAUSA_REVELACAO_MS);
  expect(m.tocar).toHaveBeenCalledOnce();
  expect(sonda.confetes).toBe(1);
});

test("desmontado durante toda a pausa: ao montar, revela na hora", () => {
  const m = montar({ eu: "ana", rodada: revelacao("ana") });
  avancar(200);
  m.unmount();
  avancar(PAUSA_REVELACAO_MS);
  m.montarDeNovo();
  avancar(0);
  expect(naPausa()).toBe(false);
  expect(m.tocar).toHaveBeenCalledExactlyOnceWith("ganhou");
});

test("CEN-45 · ninguém venceu", () => {
  const r = rodada({
    escalados: ["ana", "pedro"],
    resultado: {
      tipo: "ninguem",
      vencedores: [],
      ordem: [item("ana", "Ana", null, "queimou"), item("pedro", "Pedro", null, "naoApertou")],
      empate: null,
    },
  });
  const { tocar, container } = montar({ eu: "ana", rodada: r });
  avancar(PAUSA_REVELACAO_MS);
  expect(titulo()).toBe("NINGUÉM VENCEU");
  expect(container.querySelector(".mensagem-semVencedor")).not.toBeNull();
  expect(textoDoBotao()).toBe("QUEIMOU!");
  const linhas = within(screen.getByRole("list", { name: "ORDEM DE CHEGADA" })).getAllByRole(
    "listitem",
  );
  expect(linhas.map(legivel)).toEqual(["AnaQUEIMOU", "PedroNÃO APERTOU"]);
  expect(tocar).not.toHaveBeenCalled();
  expect(sonda.confetes).toBe(0);
});

test.each([
  ["ana", "APERTOU", "MEU TEMPO: 0,312"],
  ["pedro", "QUEIMOU!", "MEU TEMPO: vazio"],
  ["maria", "NÃO APERTOU", "MEU TEMPO: vazio"],
])("CEN-36 · parada sem pausa (%s)", (eu, noBotao, meuTempo) => {
  const r = rodada({
    estado: "parada",
    respondeu: ["ana", "pedro"],
    resultado: {
      tipo: "parada",
      vencedores: [],
      // só quem respondeu; a Vó Maria, escalada, não apertou antes da parada
      ordem: [
        item("ana", "Ana", 1, "tempo", eu === "ana" ? 312 : null),
        item("pedro", "Pedro", null, "queimou"),
      ],
      empate: null,
    },
  });
  const { tocar, container } = montar({
    eu,
    rodada: r,
    tela: { tipo: "parada", rodadaId: "r1", escaladoParaProxima: false },
  });
  expect(naPausa()).toBe(false);
  expect(titulo()).toBe("RODADA PARADA");
  expect(container.querySelector(".mensagem-parada")).not.toBeNull();
  expect(textoDoBotao()).toBe(noBotao);
  expect(screen.queryByText("PERDEU · 1º")).toBeNull();
  expect(screen.getByRole("img", { name: meuTempo })).toBeDefined();
  avancar(PAUSA_REVELACAO_MS);
  expect(tocar).not.toHaveBeenCalled();
  expect(sonda.confetes).toBe(0);
});

test("CEN-36 · parada: quem não estava escalado não tem botão", () => {
  const r = rodada({
    estado: "parada",
    escalados: ["ana"],
    resultado: { tipo: "parada", vencedores: [], ordem: [], empate: null },
  });
  montar({
    eu: "zeca",
    rodada: r,
    tela: { tipo: "parada", rodadaId: "r1", escaladoParaProxima: false },
  });
  expect(titulo()).toBe("RODADA PARADA");
  expect(botao()).toBeNull();
  expect(screen.queryByRole("img", { name: /MEU TEMPO/ })).toBeNull();
});

type Empate = "pendente" | "dividido" | "ignorado" | "desempatado";

/** Ana e Pedro empataram em 0,287; a Vó Maria chegou depois (CEN-46). */
function empate(tipo: Empate, eu: string, empatados = ["ana", "pedro"]): RodadaVisivel {
  const ms = (id: string) => (empatados.includes(id) || id === eu ? 287 : null);
  return rodada({
    escalados: ["ana", "pedro", "maria", "zeca"],
    resultado: {
      tipo: "empate",
      vencedores: empatados,
      ordem: [
        item("ana", "Ana", 1, "tempo", ms("ana")),
        item("pedro", "Pedro", 1, "tempo", ms("pedro")),
        ...(empatados.includes("zeca") ? [item("zeca", "Zeca", 1, "tempo", 287)] : []),
        item(
          "maria",
          "Vó Maria",
          empatados.includes("zeca") ? 4 : 3,
          "tempo",
          eu === "maria" ? 540 : null,
        ),
      ],
      empate: tipo,
    },
  });
}

test.each<[Empate, string, string, string, string | null]>([
  // linha, quem vê, botão, mensagem, apoio
  ["pendente", "ana", "APERTOU", "EMPATE!", "Ana × Pedro · O organizador vai decidir"],
  ["pendente", "maria", "PERDEU · 3º", "EMPATE!", "Ana × Pedro · O organizador vai decidir"],
  ["dividido", "ana", "VOCÊ GANHOU!", "OS DOIS GANHAM!", "Ana × Pedro"],
  ["dividido", "maria", "PERDEU · 3º", "OS DOIS GANHAM!", "Ana × Pedro"],
  ["ignorado", "ana", "APERTOU", "NINGUÉM VENCEU", null],
  ["ignorado", "maria", "PERDEU · 3º", "NINGUÉM VENCEU", null],
  ["desempatado", "ana", "APERTOU", "EMPATE!", null],
  ["desempatado", "maria", "PERDEU · 3º", "EMPATE!", null],
])("CEN-46 · D-66 · empate %s visto por %s", (tipo, eu, noBotao, textoTitulo, apoio) => {
  const { tocar, container } = montar({ eu, rodada: empate(tipo, eu) });
  avancar(PAUSA_REVELACAO_MS);
  expect(textoDoBotao()).toBe(noBotao);
  expect(titulo()).toBe(textoTitulo);
  const textoApoio = container.querySelector(".mensagem-apoio")?.textContent ?? null;
  expect(textoApoio).toBe(apoio);
  // o empate nunca toca nem solta confete na revelação: o dividido é da virada (efeitos)
  expect(tocar).not.toHaveBeenCalled();
  expect(sonda.confetes).toBe(0);
  // empatado vê o próprio tempo
  if (eu === "ana") expect(screen.getByRole("img", { name: "MEU TEMPO: 0,287" })).toBeDefined();
});

test("CEN-46 · D-66 · tons do empate", () => {
  const pendente = montar({
    eu: "ana",
    rodada: empate("pendente", "ana"),
    tela: telaResultado(false),
  });
  expect(pendente.container.querySelector(".mensagem-empate")).not.toBeNull();
  pendente.unmount();
  const dividido = montar({
    eu: "ana",
    rodada: empate("dividido", "ana"),
    tela: telaResultado(false),
  });
  expect(dividido.container.querySelector(".mensagem-vitoria")).not.toBeNull();
  dividido.unmount();
  const ignorado = montar({
    eu: "ana",
    rodada: empate("ignorado", "ana"),
    tela: telaResultado(false),
  });
  expect(ignorado.container.querySelector(".mensagem-semVencedor")).not.toBeNull();
});

test("CEN-46 · D-66 · dividido entre três é TODOS GANHAM!", () => {
  montar({
    eu: "zeca",
    rodada: empate("dividido", "zeca", ["ana", "pedro", "zeca"]),
    tela: telaResultado(false),
  });
  expect(titulo()).toBe("TODOS GANHAM!");
  expect(textoDoBotao()).toBe("VOCÊ GANHOU!");
});

test("CEN-46 · D-66 · a virada para dividido vista ao vivo solta o confete; aberta depois, não", () => {
  // aberta já no dividido: sem confete
  const depois = montar({
    eu: "maria",
    rodada: empate("dividido", "maria"),
    tela: telaResultado(false),
    confeteExtra: 2,
  });
  avancar(PAUSA_REVELACAO_MS);
  expect(sonda.confetes).toBe(0);
  depois.unmount();

  // ao vivo: o resultado pendente na tela e o efeito da virada sobe o confeteExtra
  esquecerMemorias();
  const m = montar({
    eu: "maria",
    rodada: empate("pendente", "maria"),
    tela: telaResultado(false),
    confeteExtra: 2,
  });
  expect(sonda.confetes).toBe(0);
  m.trocar(retratoJogo("maria", empate("dividido", "maria")), 3);
  expect(titulo()).toBe("OS DOIS GANHAM!");
  expect(sonda.confetes).toBe(1);
  // o som de ganhou da virada é dos efeitos, não do módulo
  expect(m.tocar).not.toHaveBeenCalled();
});

test("D-26 · o meu tempo e o do vencedor; o dos outros não", () => {
  montar({ eu: "maria", rodada: revelacao("maria"), tela: telaResultado(false) });
  expect(screen.getByRole("img", { name: "MEU TEMPO: 0,540" })).toBeDefined();
  const linhas = within(screen.getByRole("list", { name: "ORDEM DE CHEGADA" })).getAllByRole(
    "listitem",
  );
  expect(linhas.map(legivel)).toEqual(["1ºAna0,312", "2ºVó Maria0,540", "PedroQUEIMOU"]);
  // a minha linha em destaque
  expect(linhas[1]?.className).toContain("lista-destaque");
});

test("D-26 · quem não estava na rodada não tem botão nem MEU TEMPO", () => {
  montar({ eu: "zeca", rodada: revelacao("zeca"), tela: telaResultado(false) });
  expect(titulo()).toBe("ANA VENCEU!");
  expect(botao()).toBeNull();
  expect(screen.queryByRole("img", { name: /MEU TEMPO/ })).toBeNull();
});

test("D-67 · escalado para a próxima mostra o aviso", () => {
  const { unmount } = montar({
    eu: "zeca",
    rodada: revelacao("zeca"),
    tela: telaResultado(false, true),
  });
  expect(screen.getByText("Você foi escalado para a próxima")).toBeDefined();
  unmount();
  montar({ eu: "zeca", rodada: revelacao("zeca"), tela: telaResultado(false, false) });
  expect(screen.queryByText("Você foi escalado para a próxima")).toBeNull();
});

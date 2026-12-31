import {
  criarJogo,
  type DadosAvatar,
  type JogadorVisivel,
  projetar,
  type Retrato,
  type RodadaVisivel,
} from "@bdv/domain";
import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { esquecerMemorias, memoriaDe } from "../jogador/memoriaDaPagina.ts";
import { TelaoFim } from "./TelaoFim.tsx";
import { TelaoParado } from "./TelaoParado.tsx";
import { TelaoParada, TelaoRevelacao } from "./TelaoRevelacao.tsx";
import { TelaoRodada } from "./TelaoRodada.tsx";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;
type RetratoFim = Extract<Retrato, { tipo: "fim" }>;

const ORIGEM = "https://botaodavez.app";
const avatar = (semente: string): DadosAvatar => ({ estilo: "fun-emoji", semente });

function jogador(id: string, nome: string): JogadorVisivel {
  return {
    participacaoId: id,
    nome,
    avatar: avatar(nome),
    presenca: "online",
    vistoPorUltimo: null,
  };
}

function varios(n: number): JogadorVisivel[] {
  return Array.from({ length: n }, (_, i) => jogador(`j${i + 1}`, `Jogador ${i + 1}`));
}

function retrato(jogadores: JogadorVisivel[] = [], rodada: RodadaVisivel | null = null) {
  const r = projetar(criarJogo({ codigo: "KHEAM", nome: "Natal 2026" }), { tipo: "telao" });
  if (r.tipo !== "jogo") throw new Error(r.tipo);
  return { ...r, jogadores, rodada } satisfies RetratoJogo;
}

function rodada(escalados: string[], respondeu: string[] = []): RodadaVisivel {
  return {
    id: "r1",
    numero: 3,
    estado: "emAndamento",
    duracaoAmareloMs: 1500,
    escalados,
    respondeu,
    respostas: {},
    resultado: null,
    desempateDe: null,
  };
}

beforeEach(() => esquecerMemorias());
afterEach(() => {
  vi.useRealTimers();
  esquecerMemorias();
});

test("o telão não usa modo compacto", () => {
  const { container } = render(<TelaoParado retrato={retrato(varios(30))} origem={ORIGEM} />);
  expect(container.querySelector(".lista-compacta")).toBeNull();
  expect(container.querySelectorAll(".lista-nome")).toHaveLength(30);
  const r = retrato(varios(16), rodada(varios(16).map((j) => j.participacaoId)));
  const rodadaNaTela = render(<TelaoRodada retrato={r} />);
  expect(rodadaNaTela.container.querySelector(".lista-compacta")).toBeNull();
});

test("esperando sem ninguém: Entre em <host>/<código> sem http", () => {
  const { container } = render(<TelaoParado retrato={retrato()} origem={ORIGEM} />);
  expect(container.textContent).not.toContain("Aponte a câmera");
  expect(screen.getByText("Entre em botaodavez.app/KHEAM")).toBeDefined();
  expect(container.textContent).not.toContain("http");
  // sem vencedor ainda, nenhum display só para dizer isso
  expect(container.textContent).not.toMatch(/ÚLTIMOS? VENCEDOR/);
});

test("esperando com 16: os 16 nomes em 2 colunas", () => {
  render(<TelaoParado retrato={retrato(varios(16))} origem={ORIGEM} />);
  const lista = screen.getByRole("list", { name: "JOGADORES" });
  expect(lista.getAttribute("data-colunas")).toBe("2");
  for (let i = 1; i <= 16; i++) expect(within(lista).getByText(`Jogador ${i}`)).toBeDefined();
});

test("CEN-30 · rodada: RODADA 3, o confronto, VALENDO! e o sinal, sem tempo", () => {
  const r = retrato([jogador("n", "Natan"), jogador("f", "Fer")], rodada(["n", "f"], ["n"]));
  const { container } = render(<TelaoRodada retrato={r} />);
  expect(screen.getByText("RODADA 3")).toBeDefined();
  expect(screen.getByText("VALENDO!")).toBeDefined();
  expect(screen.getByText("Natan × Fer")).toBeDefined();
  expect(container.textContent).not.toContain("JÁ APERTARAM");
  const lista = screen.getByRole("list", { name: "JOGADORES" });
  expect(within(lista).getAllByRole("listitem")[0]?.textContent).toContain("Já apertou");
  expect(within(lista).getAllByRole("listitem")[1]?.textContent).toContain("Aguardando");
  expect(container.textContent).not.toMatch(/\d,\d{3}/);
});

test("rodada com 8: VALENDO! sozinho domina, sem contagem", () => {
  const todos = varios(8);
  const { container } = render(
    <TelaoRodada retrato={retrato(todos, rodada(todos.map((j) => j.participacaoId)))} />,
  );
  expect(container.querySelector(".telao-heroi")?.textContent).toBe("VALENDO!");
  expect(screen.getAllByText("VALENDO!")).toHaveLength(1);
  expect(container.textContent).not.toMatch(/NA DISPUTA|JÁ APERTARAM/);
});

test("resultado: o vencedor em herói e a ordem sem tempos com QUEIMOU e NÃO APERTOU no detalhe", () => {
  const jogadores = [jogador("a", "Ana"), jogador("p", "Pedro"), jogador("b", "Bia")];
  const r: RetratoJogo = retrato(jogadores, {
    ...rodada(["a", "p", "b"], ["a", "p", "b"]),
    estado: "fechada",
    resultado: {
      tipo: "vencedor",
      vencedores: ["a"],
      empate: null,
      ordem: [
        {
          participacaoId: "p",
          nome: "Pedro",
          avatar: avatar("Pedro"),
          posicao: null,
          situacao: "queimou",
          ms: null,
        },
        {
          participacaoId: "a",
          nome: "Ana",
          avatar: avatar("Ana"),
          posicao: 1,
          situacao: "tempo",
          ms: 312,
        },
        {
          participacaoId: "b",
          nome: "Bia",
          avatar: avatar("Bia"),
          posicao: null,
          situacao: "naoApertou",
          ms: null,
        },
      ],
    },
  });
  const { container } = render(
    <TelaoRevelacao
      retrato={r}
      rodadaId="r1"
      comPausa={false}
      memoria={memoriaDe("telao:KHEAM")}
      aoComecar={() => {}}
      aoVitoria={() => {}}
      aoMudarPausa={() => {}}
    />,
  );
  const heroi = container.querySelector(".telao-heroi");
  expect(heroi?.textContent).toContain("ANA VENCEU!");
  const ordem = screen.getByRole("list", { name: "ORDEM DE CHEGADA" });
  const itens = within(ordem).getAllByRole("listitem");
  expect(itens.map((i) => i.querySelector(".lista-nome")?.textContent)).toEqual([
    "Ana",
    "Pedro",
    "Bia",
  ]);
  expect(itens[0]?.className).not.toContain("lista-destaque");
  expect(itens[1]?.querySelector(".lista-detalhe")?.textContent).toBe("QUEIMOU");
  expect(itens[2]?.querySelector(".lista-detalhe")?.textContent).toBe("NÃO APERTOU");
  expect(ordem.querySelector(".lista-valor")).toBeNull();
});

test("empate dividido: VENCERAM sem o tempo, como na main", () => {
  const ordem = [
    { id: "a", nome: "Ana" },
    { id: "p", nome: "Pedro" },
  ].map(({ id, nome }) => ({
    participacaoId: id,
    nome,
    avatar: avatar(nome),
    posicao: 1,
    situacao: "tempo" as const,
    ms: 300,
  }));
  const r = retrato([jogador("a", "Ana"), jogador("p", "Pedro")], {
    ...rodada(["a", "p"], ["a", "p"]),
    estado: "fechada",
    resultado: { tipo: "empate", empate: "dividido", vencedores: ["a", "p"], ordem },
  });
  const { container } = render(<TelaoParada retrato={r} />);
  expect(container.querySelector(".mensagem")?.textContent).not.toContain("0,300");
});

test("FIM: FIM DE JOGO! da main, dourado, e empatados na mesma linha", () => {
  const fim: RetratoFim = {
    tipo: "fim",
    nomeJogo: "Natal 2026",
    eu: null,
    placar: [
      { participacaoId: "a", nome: "Ana", avatar: avatar("Ana"), vitorias: 3, melhorMs: 280 },
      { participacaoId: "p", nome: "Pedro", avatar: avatar("Pedro"), vitorias: 3, melhorMs: 300 },
      { participacaoId: "b", nome: "Bia", avatar: avatar("Bia"), vitorias: 1, melhorMs: 410 },
    ],
    posicoes: [1, 1, 3],
    melhorDaNoite: { participacaoId: "a", nome: "Ana", avatar: avatar("Ana"), ms: 280 },
  };
  const { container } = render(<TelaoFim retrato={fim} />);
  // o tom "vitoria" é o dourado, como na main
  expect(container.querySelector(".mensagem-vitoria .mensagem-titulo")?.textContent).toBe(
    "FIM DE JOGO!",
  );
  expect(container.textContent).not.toContain("MAIS VITÓRIAS");
  expect(container.textContent).not.toMatch(/CAMPE(Ã|ÃO|ÕES)/i);
  const campeao = container.querySelector(".telao-campeao");
  expect(campeao?.querySelector(".telao-campeao-nome")?.textContent).toBe("Ana e Pedro");
  expect(campeao?.textContent).toContain("3 vitórias");
  expect(campeao?.querySelectorAll(".avatar")).toHaveLength(2);
  expect(screen.getByText("MELHOR TEMPO DA NOITE · Ana · 0,280")).toBeDefined();
});

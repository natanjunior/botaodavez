import { readFileSync } from "node:fs";
import {
  type Ator,
  type Comando,
  criarJogo,
  type EstadoJogo,
  type MensagemCliente,
  projetar,
  type Resposta,
  reduzir,
} from "@bdv/domain";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  chaveDaMesa,
  esquecerMemorias,
  type MemoriaJogo,
  memoriaDe,
  registrarRetrato,
} from "../jogador/memoriaDaPagina.ts";
import { BlocoRodada } from "./BlocoRodada.tsx";
import {
  comandos,
  desfazerMesa,
  jogador as linha,
  montarMesa,
  prepararMesa,
  type RetratoJogo,
  receberRetrato,
} from "./mesaDeTeste.tsx";
import { mesaDoOrganizador } from "./mesaDoOrganizador.ts";
import { type Escalacao, useEscalacao } from "./useEscalacao.ts";

const SISTEMA: Ator = { tipo: "sistema" };
const ORG: Ator = { tipo: "organizador" };
const quem = (participacaoId: string): Ator => ({ tipo: "jogador", participacaoId });
const t = (ms: number): Resposta => ({ tipo: "tempo", ms });
const Q: Resposta = { tipo: "queimou" };
const N: Resposta = { tipo: "naoApertou" };
const NOITE = new Date(2026, 11, 24, 22, 0).getTime();

/** A mesa vivida pelo domínio: o estado, a memória da página e o último retrato registrado. */
let estado: EstadoJogo;
let memoria: MemoriaJogo;
let retrato: RetratoJogo;

function fazer(ator: Ator, comando: Comando, agora = NOITE): void {
  const saida = reduzir(estado, ator, comando, agora);
  if (!saida.ok) throw new Error(`Recusado: ${JSON.stringify(saida.recusa)}`);
  estado = saida.estado;
  const r = projetar(estado, { tipo: "organizador" });
  if (r.tipo !== "jogo") throw new Error(`retrato ${r.tipo}`);
  retrato = r;
  registrarRetrato(memoria, r, { conexao: 1, chegada: 0 });
}

/** Jogo com essas pessoas ativas e online; `"ana"` → `"Ana"`. */
function jogoCom(ids: string[]): void {
  estado = criarJogo({ codigo: "K7M4Q", nome: "Natal" });
  memoria = memoriaDe(chaveDaMesa("K7M4Q"));
  for (const id of ids) {
    const nome = id.charAt(0).toUpperCase() + id.slice(1);
    fazer(SISTEMA, {
      tipo: "pedirEntrada",
      participacaoId: id,
      identidade: `id-${id}`,
      nome,
      avatar: { estilo: "fun-emoji", semente: nome },
      organizador: false,
    });
    fazer(ORG, { tipo: "aceitar", participacaoId: id });
  }
}

const escalar = (ids: string[]) => fazer(ORG, { tipo: "escalar", participacaoIds: ids });
const jogar = (rodadaId: string) => fazer(ORG, { tipo: "jogar", rodadaId, sorteio: 0.45 });
const responder = (id: string, rodadaId: string, resposta: Resposta) =>
  fazer(quem(id), { tipo: "responder", rodadaId, resposta }, NOITE + 3000);
const cair = (id: string) => fazer(quem(id), { tipo: "desconectou" });

function disputar(rodadaId: string, respostas: Record<string, Resposta>): void {
  escalar(Object.keys(respostas));
  jogar(rodadaId);
  for (const [id, resposta] of Object.entries(respostas)) responder(id, rodadaId, resposta);
}

function vista(conectada = true, agora = NOITE + 60_000) {
  return mesaDoOrganizador({ retrato, memoria, agora, conectada });
}

/** O bloco sozinho, com o `useEscalacao` de verdade em volta do mesmo `comandar`. */
function Bloco({
  comandar,
  conectada,
  aoTrocarJogadores,
  aoPassarDaTrava = () => {},
  agora,
  afundada,
}: {
  comandar(m: MensagemCliente): boolean;
  conectada: boolean;
  aoTrocarJogadores(): void;
  aoPassarDaTrava?(): void;
  agora?: number;
  afundada: "jogar" | "parar" | null;
}) {
  const escalacao: Escalacao = useEscalacao({
    escalacao: retrato.escalacao,
    ultimaRecusa: null,
    comandar,
  });
  return (
    <BlocoRodada
      vista={vista(conectada, agora)}
      comandar={comandar}
      escalar={escalacao}
      aoTrocarJogadores={aoTrocarJogadores}
      aoPassarDaTrava={aoPassarDaTrava}
      teclaJogar={createRef()}
      teclaParar={createRef()}
      afundada={afundada}
    />
  );
}

function montar(
  opcoes: { conectada?: boolean; afundada?: "jogar" | "parar" | null; enviou?: boolean } = {},
) {
  const comandar = vi.fn((_m: MensagemCliente) => opcoes.enviou ?? true);
  const aoTrocarJogadores = vi.fn();
  render(
    <Bloco
      comandar={comandar}
      conectada={opcoes.conectada ?? true}
      aoTrocarJogadores={aoTrocarJogadores}
      afundada={opcoes.afundada ?? null}
    />,
  );
  return { comandar, aoTrocarJogadores };
}

const tecla = (nome: string) => screen.getByRole("button", { name: nome });
const semTecla = (nome: string) => screen.queryByRole("button", { name: nome });
const tocar = (nome: string) => act(async () => fireEvent.click(tecla(nome)));
const enviados = (comandar: ReturnType<typeof vi.fn>) => comandar.mock.calls.map(([m]) => m);

/** O texto do `aria-describedby` (o motivo da trava ou a consequência). */
function descricao(el: HTMLElement): string {
  return (el.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ");
}

/** Posição, nome, detalhe e o valor que o leitor de tela ouve, de uma linha da lista. */
const partes = (linha: HTMLElement) =>
  [".lista-posicao", ".lista-nome", ".lista-detalhe", ".lista-valor .sr-only"].map(
    (seletor) => linha.querySelector(seletor)?.textContent ?? "",
  );

const travada = (el: HTMLElement) => el.getAttribute("aria-disabled") === "true";

beforeEach(esquecerMemorias);

describe("BlocoRodada · livre", () => {
  test("CEN-20 · JOGAR travada com o motivo escrito", async () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana"]);
    const { comandar } = montar();
    const jogarTecla = tecla("JOGAR");
    expect(travada(jogarTecla)).toBe(true);
    expect(descricao(jogarTecla)).toBe("Escale pelo menos 2 jogadores");
    await tocar("JOGAR");
    expect(comandar).not.toHaveBeenCalled();
  });

  test("CEN-22 · JOGAR SEM ANA manda escalar sem ela e depois jogar", async () => {
    jogoCom(["ana", "pedro", "bia"]);
    escalar(["ana", "pedro", "bia"]);
    cair("ana");
    const { comandar } = montar();
    expect(travada(tecla("JOGAR"))).toBe(true);
    expect(descricao(tecla("JOGAR"))).toBe("Ana está offline");
    // o motivo mora uma vez só, no apoio embaixo da fileira
    expect(screen.getAllByText("Ana está offline")).toHaveLength(1);
    await tocar("JOGAR SEM ANA");
    expect(enviados(comandar)).toEqual([
      { tipo: "escalar", participacaoIds: ["pedro", "bia"] },
      { tipo: "jogar" },
    ]);
  });

  test("JOGAR SEM ANA que não saiu não manda o jogar", async () => {
    jogoCom(["ana", "pedro", "bia"]);
    escalar(["ana", "pedro", "bia"]);
    cair("ana");
    const { comandar } = montar({ enviou: false });
    await tocar("JOGAR SEM ANA");
    expect(enviados(comandar)).toEqual([{ tipo: "escalar", participacaoIds: ["pedro", "bia"] }]);
  });

  test("sem conexão, JOGAR SEM ANA trava com o motivo (Ruling 10)", async () => {
    jogoCom(["ana", "pedro", "bia"]);
    escalar(["ana", "pedro", "bia"]);
    cair("ana");
    const { comandar } = montar({ conectada: false });
    expect(travada(tecla("JOGAR SEM ANA"))).toBe(true);
    expect(descricao(tecla("JOGAR SEM ANA"))).toBe("Sem conexão com o servidor");
    await tocar("JOGAR SEM ANA");
    expect(comandar).not.toHaveBeenCalled();
  });

  test("livre: ESCALADOS com ONLINE e OFFLINE", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    cair("pedro");
    montar();
    const lista = screen.getByRole("list", { name: "ESCALADOS" });
    const linhas = within(lista).getAllByRole("listitem");
    expect(linhas.map((l) => l.textContent)).toEqual(["AnaOnline", "PedroOffline"]);
  });

  test("livre sem escalados: Escale quem vai disputar", () => {
    jogoCom(["ana", "pedro"]);
    montar();
    expect(screen.getByText("Escale quem vai disputar")).toBeDefined();
    expect(screen.getByRole("heading", { name: "RODADA" })).toBeDefined();
  });

  test("JOGAR manda jogar", async () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    const { comandar } = montar();
    expect(travada(tecla("JOGAR"))).toBe(false);
    await tocar("JOGAR");
    expect(enviados(comandar)).toEqual([{ tipo: "jogar" }]);
  });
});

describe("BlocoRodada · em andamento", () => {
  test("CEN-24 · durante a rodada não há JOGAR", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    jogar("r1");
    responder("ana", "r1", t(312));
    montar();
    expect(semTecla("JOGAR")).toBeNull();
    expect(semTecla("JOGAR OUTRA VEZ")).toBeNull();
    expect(screen.getByRole("heading", { name: "RODADA 1" })).toBeDefined();
    const lista = screen.getByRole("list", { name: "ESCALADOS" });
    // Só os sinais, nenhum tempo (D-73).
    expect(
      within(lista)
        .getAllByRole("listitem")
        .map((l) => l.textContent),
    ).toEqual(["AnaJá apertou", "PedroAguardando"]);
  });

  test("CEN-36 · PARAR manda parar", async () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    jogar("r1");
    const { comandar } = montar();
    await tocar("PARAR");
    expect(enviados(comandar)).toEqual([{ tipo: "parar" }]);
  });

  test("CEN-40 · FECHAR SEM PEDRO manda fecharSem", async () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    jogar("r1");
    responder("ana", "r1", t(312));
    cair("pedro");
    const { comandar } = montar();
    expect(screen.getByText("Aguardando Pedro (offline)")).toBeDefined();
    await tocar("FECHAR SEM PEDRO");
    expect(enviados(comandar)).toEqual([{ tipo: "fecharSem", participacaoId: "pedro" }]);
  });

  test("três aguardando: um FECHAR SEM por pessoa, sem key repetida, e some só o de quem saiu", () => {
    const erro = vi.spyOn(console, "error").mockImplementation(() => {});
    jogoCom(["ana", "pedro", "bia", "caio"]);
    escalar(["ana", "pedro", "bia", "caio"]);
    jogar("r1");
    responder("ana", "r1", t(312));
    cair("pedro");
    cair("bia");
    cair("caio");
    const props = {
      comandar: vi.fn(() => true),
      conectada: true,
      aoTrocarJogadores: vi.fn(),
      afundada: null,
    } as const;
    const { rerender } = render(<Bloco {...props} />);
    expect(tecla("FECHAR SEM PEDRO")).toBeDefined();
    expect(tecla("FECHAR SEM BIA")).toBeDefined();
    expect(tecla("FECHAR SEM CAIO")).toBeDefined();
    fazer(ORG, { tipo: "fecharSem", participacaoId: "bia" });
    rerender(<Bloco {...props} />);
    expect(semTecla("FECHAR SEM BIA")).toBeNull();
    expect(tecla("FECHAR SEM PEDRO")).toBeDefined();
    expect(tecla("FECHAR SEM CAIO")).toBeDefined();
    const repetida = erro.mock.calls.some((c) => String(c[0]).includes("same key"));
    erro.mockRestore();
    expect(repetida).toBe(false);
  });

  test("sem conexão, PARAR e FECHAR SEM travam com o motivo", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    jogar("r1");
    cair("pedro");
    montar({ conectada: false });
    expect(descricao(tecla("PARAR"))).toBe("Sem conexão com o servidor");
    expect(descricao(tecla("FECHAR SEM PEDRO"))).toBe("Sem conexão com o servidor");
  });
});

describe("BlocoRodada · resultado", () => {
  test("CEN-43 · resultado com os tempos de todos na ordem", () => {
    jogoCom(["ana", "pedro", "bia", "caio"]);
    disputar("r1", { ana: t(312), pedro: t(450), bia: Q, caio: N });
    montar();
    expect(screen.getByText("ANA VENCEU!")).toBeDefined();
    const lista = screen.getByRole("list", { name: "ORDEM DE CHEGADA" });
    const linhas = within(lista).getAllByRole("listitem");
    expect(linhas.map(partes)).toEqual([
      ["1º", "Ana", "", "0,312"],
      ["2º", "Pedro", "", "0,450"],
      ["", "Bia", "QUEIMOU", ""],
      ["", "Caio", "NÃO APERTOU", ""],
    ]);
  });

  test("dividido sai com o tom de vitória", () => {
    jogoCom(["ana", "pedro"]);
    disputar("r1", { ana: t(300), pedro: t(300) });
    fazer(ORG, { tipo: "dividirEmpate" });
    montar();
    expect(screen.getByText("ANA E PEDRO VENCERAM!")).toBeDefined();
    expect(document.querySelector(".mensagem-vitoria")).not.toBeNull();
    expect(document.querySelector(".mensagem-empate")).toBeNull();
    expect(semTecla("DESEMPATAR")).toBeNull();
  });

  test("CEN-36 · parada: RODADA PARADA, Sem vencedor e as teclas do resultado", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    jogar("r1");
    fazer(ORG, { tipo: "parar" });
    montar();
    expect(screen.getByText("RODADA PARADA")).toBeDefined();
    expect(screen.getByText("Sem vencedor")).toBeDefined();
    expect(tecla("JOGAR OUTRA VEZ")).toBeDefined();
    expect(tecla("TROCAR JOGADORES")).toBeDefined();
  });

  test("JOGAR OUTRA VEZ com a mesma trava do JOGAR", () => {
    jogoCom(["ana", "pedro", "bia"]);
    disputar("r1", { ana: t(312), pedro: t(450), bia: t(500) });
    cair("bia");
    montar();
    expect(descricao(tecla("JOGAR OUTRA VEZ"))).toBe("Bia está offline");
    expect(tecla("JOGAR SEM BIA")).toBeDefined();
  });
});

describe("BlocoRodada · empate", () => {
  test("CEN-46 · DESEMPATAR travada com Pedro está offline", () => {
    jogoCom(["ana", "pedro", "bia"]);
    disputar("r1", { ana: t(300), pedro: t(300), bia: t(500) });
    cair("pedro");
    montar();
    expect(screen.getByText("EMPATE!")).toBeDefined();
    expect(travada(tecla("DESEMPATAR"))).toBe(true);
    expect(descricao(tecla("DESEMPATAR"))).toBe("Pedro está offline");
    expect(travada(tecla("OS DOIS GANHAM"))).toBe(false);
  });

  test("CEN-47 · DESEMPATAR manda desempatar", async () => {
    jogoCom(["ana", "pedro", "bia"]);
    disputar("r1", { ana: t(300), pedro: t(300), bia: t(500) });
    const { comandar } = montar();
    await tocar("DESEMPATAR");
    expect(enviados(comandar)).toEqual([{ tipo: "desempatar" }]);
  });

  test("CEN-48 · OS DOIS GANHAM manda dividirEmpate", async () => {
    jogoCom(["ana", "pedro"]);
    disputar("r1", { ana: t(300), pedro: t(300) });
    const { comandar } = montar();
    await tocar("OS DOIS GANHAM");
    expect(enviados(comandar)).toEqual([{ tipo: "dividirEmpate" }]);
  });

  test("D-79 · continuam empatados com as duas teclas", () => {
    jogoCom(["ana", "pedro"]);
    disputar("r1", { ana: t(300), pedro: t(300) });
    fazer(ORG, { tipo: "desempatar", rodadaId: "r2", sorteio: 0.45 });
    fazer(ORG, { tipo: "parar" });
    montar();
    expect(screen.getByText("RODADA PARADA")).toBeDefined();
    expect(screen.getByText("Ana e Pedro continuam empatados.", { selector: "p" })).toBeDefined();
    expect(tecla("DESEMPATAR")).toBeDefined();
    expect(tecla("OS DOIS GANHAM")).toBeDefined();
  });

  test("com empate pendente, JOGAR OUTRA VEZ clicável com a consequência", async () => {
    jogoCom(["ana", "pedro"]);
    disputar("r1", { ana: t(300), pedro: t(300) });
    const { comandar } = montar();
    const outraVez = tecla("JOGAR OUTRA VEZ");
    expect(travada(outraVez)).toBe(false);
    expect(descricao(outraVez)).toBe("Jogar de novo deixa o empate sem vencedor.");
    expect(screen.getByText("Jogar de novo deixa o empate sem vencedor.")).toBeDefined();
    await tocar("JOGAR OUTRA VEZ");
    expect(enviados(comandar)).toEqual([{ tipo: "jogar" }]);
  });

  test("durante o desempate não há teclas do empate", () => {
    jogoCom(["ana", "pedro"]);
    disputar("r1", { ana: t(300), pedro: t(300) });
    fazer(ORG, { tipo: "desempatar", rodadaId: "r2", sorteio: 0.45 });
    montar();
    expect(screen.getByRole("heading", { name: "DESEMPATE" })).toBeDefined();
    expect(semTecla("DESEMPATAR")).toBeNull();
    expect(semTecla("OS DOIS GANHAM")).toBeNull();
  });
});

describe("BlocoRodada · teclas", () => {
  test("o selo ESPAÇO não existe e a dica só aparece com o atalho valendo", async () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    montar();
    expect(tecla("JOGAR").getAttribute("aria-keyshortcuts")).toBe("Space");
    expect(screen.queryByText("ESPAÇO")).toBeNull();
    expect(document.querySelector("kbd")).toBeNull();
    act(() => tecla("JOGAR").focus());
    expect((await screen.findAllByText("Atalho: barra de espaço")).length).toBeGreaterThan(0);
    jogar("r1");
    cleanup();
    montar();
    expect(tecla("PARAR").getAttribute("aria-keyshortcuts")).toBe("Escape");
    expect(screen.queryByText("ESC")).toBeNull();
    // travada (só um escalado): sem atalho e sem dica
    cleanup();
    jogoCom(["ana", "pedro"]);
    escalar(["ana"]);
    montar();
    expect(tecla("JOGAR").hasAttribute("aria-keyshortcuts")).toBe(false);
  });

  test("sem atalho em tela de toque", () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (consulta: string) =>
        ({
          matches: consulta === "(hover: none)",
          media: consulta,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    );
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    montar();
    expect(tecla("JOGAR").hasAttribute("aria-keyshortcuts")).toBe(false);
    vi.restoreAllMocks();
  });

  test("as duas casas têm a mesma classe de tamanho e a vazia é reservada", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    jogar("r1");
    montar();
    const casas = [...document.querySelectorAll(".rodada-fileira > .rodada-casa")];
    expect(casas.map((c) => c.className)).toEqual(["rodada-casa", "rodada-casa"]);
    expect(casas[0]?.hasAttribute("data-vazia")).toBe(true);
    expect(casas[0]?.getAttribute("aria-hidden")).toBe("true");
    expect(casas[1]?.textContent).toBe("PARAR");
  });

  test("apoio com o ícone de alerta e a cor de erro", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana"]);
    montar();
    const apoio = document.querySelector(".rodada-apoio");
    expect(apoio?.textContent).toBe("Escale pelo menos 2 jogadores");
    expect(apoio?.querySelector("svg.icone")).not.toBeNull();
    const css = readFileSync("src/organizador/bloco-rodada.css", "utf8");
    expect(css).toMatch(/\.rodada-apoio \{[^}]*color: var\(--erro\)/);
  });

  test("N10 · TROCAR JOGADORES chama aoTrocarJogadores e não manda comando", async () => {
    jogoCom(["ana", "pedro"]);
    disputar("r1", { ana: t(312), pedro: t(450) });
    const { comandar, aoTrocarJogadores } = montar();
    await tocar("TROCAR JOGADORES");
    expect(aoTrocarJogadores).toHaveBeenCalledTimes(1);
    expect(comandar).not.toHaveBeenCalled();
  });

  test("afundada vira pressionada na tecla do atalho", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    montar({ afundada: "jogar" });
    expect(tecla("JOGAR").classList.contains("tecla-pressionada")).toBe(true);
  });

  test("JOGAR que vira PARAR leva o foco ao título, não ao PARAR", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    const comandar = vi.fn(() => true);
    const props = {
      comandar,
      conectada: true,
      aoTrocarJogadores: vi.fn(),
      afundada: null,
    } as const;
    const { rerender } = render(<Bloco {...props} />);
    tecla("JOGAR").focus();
    jogar("r1");
    rerender(<Bloco {...props} />);
    // um segundo Enter no PARAR pararia a rodada que acabou de começar
    expect(document.activeElement?.classList.contains("bloco-titulo")).toBe(true);
  });

  test("PARAR focado e a rodada fecha empatada: o foco vai ao título, não ao JOGAR OUTRA VEZ", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    jogar("r1");
    const props = {
      comandar: vi.fn(() => true),
      conectada: true,
      aoTrocarJogadores: vi.fn(),
      afundada: null,
    } as const;
    const { rerender } = render(<Bloco {...props} />);
    tecla("PARAR").focus();
    responder("ana", "r1", t(300));
    responder("pedro", "r1", t(300));
    rerender(<Bloco {...props} />);
    expect(screen.getByText("EMPATE!")).toBeDefined();
    expect(document.activeElement).not.toBe(tecla("JOGAR OUTRA VEZ"));
    expect(document.activeElement?.classList.contains("bloco-titulo")).toBe(true);
  });

  test("E5 T11 · depois de JOGAR o foco vai ao título da RODADA, não a JOGAR OUTRA VEZ", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    const props = {
      comandar: vi.fn(() => true),
      conectada: true,
      aoTrocarJogadores: vi.fn(),
      afundada: null,
    } as const;
    const { rerender } = render(<Bloco {...props} />);
    tecla("JOGAR").focus();
    jogar("r1");
    rerender(<Bloco {...props} />);
    responder("ana", "r1", t(300));
    responder("pedro", "r1", t(500));
    rerender(<Bloco {...props} />);
    expect(screen.getByText("ANA VENCEU!")).toBeDefined();
    expect(document.activeElement).not.toBe(tecla("JOGAR OUTRA VEZ"));
    expect(document.activeElement?.classList.contains("bloco-titulo")).toBe(true);
  });

  test("PARAR focado e a rodada fecha sem empate: o foco vai ao título, não ao JOGAR OUTRA VEZ", () => {
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    jogar("r1");
    const props = {
      comandar: vi.fn(() => true),
      conectada: true,
      aoTrocarJogadores: vi.fn(),
      afundada: null,
    } as const;
    const { rerender } = render(<Bloco {...props} />);
    tecla("PARAR").focus();
    responder("ana", "r1", t(300));
    responder("pedro", "r1", t(500));
    rerender(<Bloco {...props} />);
    expect(document.activeElement).not.toBe(tecla("JOGAR OUTRA VEZ"));
    expect(document.activeElement?.classList.contains("bloco-titulo")).toBe(true);
  });
});

describe("BlocoRodada · na mesa", () => {
  beforeEach(prepararMesa);
  afterEach(desfazerMesa);

  test("CEN-49 · N10 · JOGAR OUTRA VEZ manda jogar e TROCAR JOGADORES leva o foco ao título de JOGADORES sem escalar", async () => {
    jogoCom(["ana", "pedro"]);
    disputar("r1", { ana: t(312), pedro: t(450) });
    const ws = await montarMesa();
    receberRetrato(ws, retrato);
    await tocar("JOGAR OUTRA VEZ");
    await tocar("TROCAR JOGADORES");
    expect(comandos(ws)).toEqual([{ tipo: "jogar" }]);
    expect(document.activeElement).toBe(document.getElementById("mesa-titulo-jogadores"));
  });
});

describe("BlocoRodada · a trava passa", () => {
  const RODADA = {
    id: "r1",
    numero: 1,
    estado: "emAndamento" as const,
    duracaoAmareloMs: 2400,
    escalados: ["ana", "pedro"],
    respondeu: ["ana"],
    respostas: { ana: t(300) },
    resultado: null,
    desempateDe: null,
  };
  const PARTES = {
    jogadores: [linha("ana", "Ana"), linha("pedro", "Pedro")],
    escalacao: ["ana", "pedro"],
    rodada: RODADA,
  };

  beforeEach(prepararMesa);
  afterEach(() => {
    cleanup();
    desfazerMesa();
    vi.useRealTimers();
  });

  async function montarNoRelogioFalso() {
    const ws = await montarMesa();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    receberRetrato(ws, PARTES);
    return ws;
  }

  const andar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

  test("sem retrato novo, FECHAR SEM aparece quando a trava passa", async () => {
    const ws = await montarNoRelogioFalso();
    await andar(15_399);
    expect(semTecla("FECHAR SEM PEDRO")).toBeNull();
    await andar(1);
    expect(screen.getByText("Aguardando Pedro")).toBeDefined();
    await tocar("FECHAR SEM PEDRO");
    expect(comandos(ws)).toEqual([{ tipo: "fecharSem", participacaoId: "pedro" }]);
  });

  test("o agendamento é limpo ao desmontar", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    vi.setSystemTime(NOITE);
    jogoCom(["ana", "pedro"]);
    escalar(["ana", "pedro"]);
    jogar("r1");
    const aoPassarDaTrava = vi.fn();
    const montarBloco = () =>
      render(
        <Bloco
          comandar={() => true}
          conectada
          aoTrocarJogadores={() => {}}
          aoPassarDaTrava={aoPassarDaTrava}
          agora={NOITE}
          afundada={null}
        />,
      );
    montarBloco().unmount();
    await andar(60_000);
    expect(aoPassarDaTrava).not.toHaveBeenCalled();

    // montado antes da trava, chama uma vez quando ela passa
    vi.setSystemTime(NOITE);
    montarBloco();
    await andar(60_000);
    expect(aoPassarDaTrava).toHaveBeenCalledTimes(1);
  });
});

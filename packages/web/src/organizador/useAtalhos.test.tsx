import {
  type Ator,
  type Comando,
  criarJogo,
  type EstadoJogo,
  projetar,
  type Resposta,
  reduzir,
} from "@bdv/domain";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  comandos,
  desfazerMesa,
  jogador,
  montarMesa,
  prepararMesa,
  type RetratoJogo,
  receberRetrato,
} from "./mesaDeTeste.tsx";

const ANA = jogador("a", "Ana");
const PEDRO = jogador("p", "Pedro");
const BIA = jogador("b", "Bia");
const TODOS = [ANA, PEDRO, BIA];

const SISTEMA: Ator = { tipo: "sistema" };
const ORG: Ator = { tipo: "organizador" };
const NOITE = new Date(2026, 11, 24, 22, 0).getTime();

/** O retrato que o domínio projeta depois destes comandos, com Ana, Pedro e Bia na sala. */
function retratoDoDominio(passos: [Ator, Comando][]): RetratoJogo {
  let estado: EstadoJogo = criarJogo({ codigo: "K7M4Q", nome: "Natal 2026" });
  const entrar: [Ator, Comando][] = TODOS.flatMap(({ participacaoId, nome, avatar }) => [
    [
      SISTEMA,
      {
        tipo: "pedirEntrada",
        participacaoId,
        identidade: `id-${participacaoId}`,
        nome,
        avatar,
        organizador: false,
      },
    ],
    [ORG, { tipo: "aceitar", participacaoId }],
  ]);
  for (const [ator, comando] of [...entrar, ...passos]) {
    // a resposta chega depois do amarelo e do verde: qualquer tempo passa no anti-trapaça (S-05)
    const agora = comando.tipo === "responder" ? NOITE + 12_400 : NOITE;
    const saida = reduzir(estado, ator, comando, agora);
    if (!saida.ok) throw new Error(`Recusado: ${JSON.stringify(saida.recusa)}`);
    estado = saida.estado;
  }
  const r = projetar(estado, { tipo: "organizador" });
  if (r.tipo !== "jogo") throw new Error(r.tipo);
  return r;
}

const escalar = (ids: string[]): [Ator, Comando] => [
  ORG,
  { tipo: "escalar", participacaoIds: ids },
];
const jogar = (rodadaId: string): [Ator, Comando] => [
  ORG,
  { tipo: "jogar", rodadaId, sorteio: 0.45 },
];
const responder = (id: string, rodadaId: string, ms: number): [Ator, Comando] => [
  { tipo: "jogador", participacaoId: id },
  { tipo: "responder", rodadaId, resposta: { tipo: "tempo", ms } satisfies Resposta },
];

/** Ana e Pedro escalados, a tecla laranja destravada. */
const LIVRE = () => retratoDoDominio([escalar(["a", "p"])]);
const EM_ANDAMENTO = () => retratoDoDominio([escalar(["a", "p"]), jogar("r1")]);

const tecla = (nome: string) => screen.getByRole("button", { name: nome });
const main = () => screen.getByRole("main");
const tipos = (ws: Parameters<typeof comandos>[0]) =>
  comandos(ws).map((c) => (c as { tipo: string }).tipo);

beforeEach(prepararMesa);
afterEach(desfazerMesa);

test("espaço joga e Esc para", async () => {
  const user = userEvent.setup();
  const ws = await montarMesa();
  receberRetrato(ws, LIVRE());
  await user.keyboard(" ");
  expect(tipos(ws)).toEqual(["jogar"]);
  receberRetrato(ws, EM_ANDAMENTO());
  await user.keyboard("{Escape}");
  expect(tipos(ws)).toEqual(["jogar", "parar"]);
});

test("clicou ESCALAR com o mouse e apertou espaço: JOGAR", async () => {
  const user = userEvent.setup();
  const ws = await montarMesa();
  receberRetrato(ws, retratoDoDominio([escalar(["a"])]));
  await user.click(tecla("ESCALAR Pedro"));
  await waitFor(() => expect(document.activeElement).toBe(main()));
  // O servidor confirma a escalação: agora o espaço pode jogar.
  receberRetrato(ws, LIVRE());
  await user.keyboard(" ");
  expect(comandos(ws)).toEqual([
    { tipo: "escalar", participacaoIds: ["a", "p"] },
    { tipo: "jogar" },
  ]);
});

test("espaço com foco de teclado numa tecla aperta a tecla", async () => {
  const user = userEvent.setup();
  const ws = await montarMesa();
  receberRetrato(ws, LIVRE());
  const escalarBia = tecla("ESCALAR Bia");
  for (let i = 0; i < 40 && document.activeElement !== escalarBia; i += 1) await user.tab();
  expect(document.activeElement).toBe(escalarBia);
  await user.keyboard(" ");
  expect(tipos(ws)).toEqual(["escalar"]);
  // O foco do teclado fica onde estava.
  expect(document.activeElement).toBe(escalarBia);
});

test("Esc com foco numa tecla para", async () => {
  const user = userEvent.setup();
  const ws = await montarMesa();
  receberRetrato(ws, EM_ANDAMENTO());
  await user.tab();
  expect(document.activeElement?.tagName).toBe("BUTTON");
  await user.keyboard("{Escape}");
  expect(tipos(ws)).toEqual(["parar"]);
});

test("nada com foco num campo", async () => {
  const user = userEvent.setup();
  const ws = await montarMesa();
  receberRetrato(ws, LIVRE());
  await user.click(tecla("RENOMEAR"));
  const campo = screen.getByRole("textbox", { name: "NOME DO JOGO" }) as HTMLInputElement;
  expect(document.activeElement).toBe(campo);
  await user.keyboard(" ");
  expect(campo.value).toBe("Natal 2026 ");
  expect(comandos(ws)).toEqual([]);
});

test("nada com janela aberta", async () => {
  const user = userEvent.setup();
  const ws = await montarMesa();
  receberRetrato(ws, EM_ANDAMENTO());
  await user.click(tecla("TIRAR DO JOGO Bia"));
  expect(screen.getByRole("alertdialog")).toBeDefined();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(comandos(ws)).toEqual([]);
});

test("o Esc que fecha a janela não para a rodada (a janela some antes do atalho)", async () => {
  const user = userEvent.setup();
  const ws = await montarMesa();
  receberRetrato(ws, EM_ANDAMENTO());
  await user.click(tecla("TIRAR DO JOGO Bia"));
  expect(screen.getByRole("alertdialog")).toBeDefined();
  // No navegador, o Radix fecha a janela no ouvinte em captura (com preventDefault) e o React a
  // tira do DOM antes da bolha chegar ao atalho. No jsdom o React não renderiza entre os ouvintes:
  // este ouvinte, em captura depois do Radix, faz a janela sumir da busca do atalho.
  const sumirJanela = (evento: KeyboardEvent) => {
    if (evento.key === "Escape")
      document.querySelector('[role="alertdialog"]')?.removeAttribute("role");
  };
  document.addEventListener("keydown", sumirJanela, true);
  try {
    await user.keyboard("{Escape}");
  } finally {
    document.removeEventListener("keydown", sumirJanela, true);
  }
  expect(comandos(ws)).toEqual([]);
});

test("D-75 · espaço não faz nada com empate pendente", async () => {
  const user = userEvent.setup();
  const ws = await montarMesa();
  receberRetrato(
    ws,
    retratoDoDominio([
      escalar(["a", "p"]),
      jogar("r1"),
      responder("a", "r1", 300),
      responder("p", "r1", 300),
    ]),
  );
  // A tecla laranja continua lá, clicável, mas o espaço não a aperta.
  expect(tecla("JOGAR OUTRA VEZ")).toBeDefined();
  await user.keyboard(" ");
  expect(comandos(ws)).toEqual([]);
});

test("tecla segurada não repete", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, LIVRE());
  act(() => {
    fireEvent.keyDown(document.body, { key: " ", code: "Space", repeat: true });
  });
  receberRetrato(ws, EM_ANDAMENTO());
  act(() => {
    fireEvent.keyDown(document.body, { key: "Escape", code: "Escape", repeat: true });
  });
  expect(comandos(ws)).toEqual([]);
});

test("nada com modificador: Alt+Espaço não joga e Ctrl+Esc não para", async () => {
  const user = userEvent.setup();
  const ws = await montarMesa();
  receberRetrato(ws, LIVRE());
  await user.keyboard("{Alt>} {/Alt}");
  await user.keyboard("{Control>} {/Control}");
  await user.keyboard("{Meta>} {/Meta}");
  await user.keyboard("{Shift>} {/Shift}");
  expect(comandos(ws)).toEqual([]);
  receberRetrato(ws, EM_ANDAMENTO());
  await user.keyboard("{Control>}{Escape}{/Control}");
  await user.keyboard("{Shift>}{Escape}{/Shift}");
  await user.keyboard("{Alt>}{Escape}{/Alt}");
  await user.keyboard("{Meta>}{Escape}{/Meta}");
  expect(comandos(ws)).toEqual([]);
  // Sem modificador, os dois voltam a valer.
  await user.keyboard("{Escape}");
  expect(tipos(ws)).toEqual(["parar"]);
});

test("a tecla afunda quando o atalho a usa", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, LIVRE());
  expect(tecla("JOGAR").classList.contains("tecla-pressionada")).toBe(false);
  // keyDown direto: o `user.keyboard` espera o keyup, e os 150 ms do afundar podiam passar antes
  act(() => {
    fireEvent.keyDown(document.body, { key: " ", code: "Space" });
  });
  expect(tecla("JOGAR").classList.contains("tecla-pressionada")).toBe(true);
  await waitFor(() => expect(tecla("JOGAR").classList.contains("tecla-pressionada")).toBe(false));
  receberRetrato(ws, EM_ANDAMENTO());
  act(() => {
    fireEvent.keyDown(document.body, { key: "Escape", code: "Escape" });
  });
  expect(tecla("PARAR").classList.contains("tecla-pressionada")).toBe(true);
  await waitFor(() => expect(tecla("PARAR").classList.contains("tecla-pressionada")).toBe(false));
});

test("com o painel da sidebar ou um menu aberto, espaço e Esc não fazem nada na rodada", async () => {
  const ws = await montarMesa();
  for (const papel of ["dialog", "menu"]) {
    const aberto = document.createElement("div");
    aberto.setAttribute("role", papel);
    document.body.append(aberto);
    receberRetrato(ws, LIVRE());
    act(() => {
      fireEvent.keyDown(document.body, { key: " ", code: "Space" });
    });
    receberRetrato(ws, EM_ANDAMENTO());
    act(() => {
      fireEvent.keyDown(document.body, { key: "Escape", code: "Escape" });
    });
    aberto.remove();
  }
  expect(comandos(ws)).toEqual([]);
});

test("o foco da área passa pelo focar", async () => {
  const user = userEvent.setup();
  const ws = await montarMesa();
  receberRetrato(ws, LIVRE());
  const foco = vi.spyOn(HTMLElement.prototype, "focus");
  await user.click(tecla("JOGAR"));
  await waitFor(() => expect(document.activeElement?.tagName).toBe("MAIN"));
  expect(foco).toHaveBeenLastCalledWith(expect.objectContaining({ preventScroll: true }));
  foco.mockRestore();
});

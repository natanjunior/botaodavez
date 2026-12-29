import type { MensagemCliente } from "@bdv/domain";
import { act, fireEvent, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { vistoPorUltimo } from "./formato.ts";
import {
  comandos,
  desfazerMesa,
  jogador,
  montarMesa,
  pedido,
  prepararMesa,
  receberRecusa,
  receberRetrato,
} from "./mesaDeTeste.tsx";
import { useEscalacao } from "./useEscalacao.ts";

const ANA = jogador("a", "Ana");
const PEDRO = jogador("p", "Pedro");
const BIA = jogador("b", "Bia");
const TODOS = [ANA, PEDRO, BIA];

const tecla = (nome: string) => screen.getByRole("button", { name: nome });
const tocar = (nome: string) => act(async () => fireEvent.click(tecla(nome)));
const escalou = (ids: string[]) => ({ tipo: "escalar", participacaoIds: ids });

beforeEach(prepararMesa);
afterEach(desfazerMesa);

test("ESCALAR manda escalar com a escalação inteira nova", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, { jogadores: TODOS, escalacao: ["p"] });
  const lista = screen.getByRole("list", { name: "JOGADORES" });
  expect(within(lista).getAllByRole("listitem")).toHaveLength(3);
  expect(screen.getByRole("button", { name: "ESCALAR Pedro", pressed: true })).toBeDefined();
  await tocar("ESCALAR Ana");
  expect(comandos(ws)).toEqual([escalou(["p", "a"])]);
});

test("ESCALAR afundada tira só aquele, na ordem", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, { jogadores: TODOS, escalacao: ["b", "a", "p"] });
  await tocar("ESCALAR Ana");
  expect(comandos(ws)).toEqual([escalou(["b", "p"])]);
});

test("dois ESCALAR rápidos antes do retrato mandam a escalação com os dois", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, { jogadores: TODOS, escalacao: [] });
  await tocar("ESCALAR Ana");
  await tocar("ESCALAR Bia");
  expect(comandos(ws)).toEqual([escalou(["a"]), escalou(["a", "b"])]);
  // O retrato do primeiro chega: o rascunho (os dois) continua valendo.
  receberRetrato(ws, { jogadores: TODOS, escalacao: ["a"] });
  await tocar("ESCALAR Pedro");
  expect(comandos(ws).at(-1)).toEqual(escalou(["a", "b", "p"]));
  // O retrato confirma o rascunho: daí em diante vale o retrato.
  receberRetrato(ws, { jogadores: TODOS, escalacao: ["a", "b", "p"] });
  receberRetrato(ws, { jogadores: TODOS, escalacao: ["b"] });
  await tocar("ESCALAR Ana");
  expect(comandos(ws).at(-1)).toEqual(escalou(["b", "a"]));
});

test("recusa do escalar devolve o valor ao retrato", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, { jogadores: TODOS, escalacao: [] });
  await tocar("ESCALAR Ana");
  receberRecusa(ws, { codigo: "jogoEncerrado" });
  // A tela sempre desenha o retrato: Ana continua NÃO ESCALADO.
  expect(tecla("ESCALAR Ana")).toBeDefined();
  await tocar("ESCALAR Pedro");
  expect(comandos(ws).at(-1)).toEqual(escalou(["p"]));
});

test("escalar vale com a pessoa offline", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, {
    jogadores: [jogador("a", "Ana", { presenca: "offline", vistoPorUltimo: Date.now() }), PEDRO],
    escalacao: [],
  });
  expect(tecla("ESCALAR Ana").getAttribute("aria-disabled")).toBeNull();
  await tocar("ESCALAR Ana");
  expect(comandos(ws)).toEqual([escalou(["a"])]);
});

test("CEN-19 · TIRAR com a janela manda tirarDoJogo", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, { jogadores: TODOS, escalacao: [] });
  await tocar("TIRAR DO JOGO Pedro");
  const janela = screen.getByRole("alertdialog");
  expect(within(janela).getByText("Tirar Pedro do jogo?")).toBeDefined();
  expect(
    within(janela).getByText("Pedro sai da sala, mas pode pedir para entrar de novo."),
  ).toBeDefined();
  expect(comandos(ws)).toEqual([]);
  await act(async () => fireEvent.click(within(janela).getByRole("button", { name: "TIRAR" })));
  expect(comandos(ws)).toEqual([{ tipo: "tirarDoJogo", participacaoId: "p" }]);
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("E5 T12 · depois de TIRAR o foco vai à lista JOGADORES", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, { jogadores: TODOS, escalacao: [] });
  // pelo teclado: a lixeira focada abre a janela (Enter = clique com `detail` 0)
  tecla("TIRAR DO JOGO Pedro").focus();
  await act(async () => fireEvent.click(tecla("TIRAR DO JOGO Pedro"), { detail: 0 }));
  await act(async () =>
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "TIRAR" })),
  );
  // a linha do Pedro ainda está lá até o retrato chegar: o foco não pode voltar à lixeira dela (um
  // Enter reabriria a janela) nem ir a outra tecla da lista. O Radix devolve o foco num
  // `setTimeout(0)` depois de fechar: esperar, em vez de contar com a ordem dos timers.
  const lista = screen.getByRole("group", { name: "JOGADORES" });
  await waitFor(() => expect(document.activeElement).toBe(lista));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  receberRetrato(ws, { jogadores: [ANA, BIA], escalacao: [] });
  expect(document.activeElement).toBe(lista);
});

test("CANCELAR na janela TIRAR devolve o foco ao TIRAR DO JOGO", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, { jogadores: TODOS, escalacao: [] });
  tecla("TIRAR DO JOGO Pedro").focus();
  await act(async () => fireEvent.click(tecla("TIRAR DO JOGO Pedro"), { detail: 0 }));
  await act(async () =>
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "CANCELAR" }),
    ),
  );
  await waitFor(() => expect(document.activeElement).toBe(tecla("TIRAR DO JOGO Pedro")));
  expect(comandos(ws)).toEqual([]);
});

test("trocar manda a escalação inteira e vira o rascunho", () => {
  const comandar = vi.fn((_m: MensagemCliente) => true);
  const { result } = renderHook(() =>
    useEscalacao({ escalacao: ["a", "p"], ultimaRecusa: null, comandar }),
  );
  let enviou = false;
  act(() => {
    enviou = result.current.trocar(["b", "a"]);
  });
  expect(enviou).toBe(true);
  // Um mudar logo depois parte do rascunho, não do retrato.
  act(() => result.current.mudar("p", true));
  act(() => result.current.mudar("b", false));
  expect(comandar.mock.calls.map(([m]) => m)).toEqual([
    escalou(["b", "a"]),
    escalou(["b", "a", "p"]),
    escalou(["a", "p"]),
  ]);
});

test("o rascunho some quando a conexão cai", () => {
  const comandar = vi.fn((_m: MensagemCliente) => true);
  const { result, rerender } = renderHook(
    ({ conectada }) => useEscalacao({ escalacao: [], ultimaRecusa: null, comandar, conectada }),
    { initialProps: { conectada: true } },
  );
  act(() => result.current.mudar("a", true));
  // O envio pode ter se perdido com a conexão: o retrato da reconexão é que vale.
  rerender({ conectada: false });
  rerender({ conectada: true });
  act(() => result.current.mudar("p", true));
  expect(comandar.mock.calls.at(-1)?.[0]).toEqual(escalou(["p"]));
});

test("trocar que não sai devolve false e não vira rascunho", () => {
  const comandar = vi.fn((_m: MensagemCliente) => false);
  const { result } = renderHook(() =>
    useEscalacao({ escalacao: ["a"], ultimaRecusa: null, comandar }),
  );
  let enviou = true;
  act(() => {
    enviou = result.current.trocar([]);
  });
  expect(enviou).toBe(false);
  act(() => result.current.mudar("p", true));
  expect(comandar.mock.calls.at(-1)?.[0]).toEqual(escalou(["a", "p"]));
});

test("CEN-18 · OFFLINE com visto por último", async () => {
  const quando = new Date();
  quando.setHours(0, 5, 0, 0);
  const ws = await montarMesa();
  receberRetrato(ws, {
    jogadores: [
      jogador("a", "Ana", { presenca: "offline", vistoPorUltimo: quando.getTime() }),
      BIA,
    ],
    escalacao: [],
  });
  const lista = screen.getByRole("list", { name: "JOGADORES" });
  const [linhaAna, linhaBia] = within(lista).getAllByRole("listitem");
  const detalhe = vistoPorUltimo(quando.getTime(), Date.now());
  expect(detalhe).toBe("visto por último às 00:05");
  expect(within(linhaAna as HTMLElement).getByText("Offline")).toBeDefined();
  expect(
    within(linhaAna as HTMLElement)
      .getByText(detalhe)
      .getAttribute("title"),
  ).toBe(detalhe);
  expect(within(linhaBia as HTMLElement).getByText("Online")).toBeDefined();
  // Volta: ONLINE sozinho, sem o visto por último.
  receberRetrato(ws, { jogadores: [jogador("a", "Ana"), BIA], escalacao: [] });
  expect(screen.queryByText(detalhe)).toBeNull();
  expect(within(lista).getAllByText("Online")).toHaveLength(2);
});

test("vazia mostra Mostre o QR para a família", async () => {
  const ws = await montarMesa();
  receberRetrato(ws);
  expect(screen.getByText("Ninguém entrou ainda. Mostre o QR para a família.")).toBeDefined();
  expect(screen.queryByRole("list", { name: "JOGADORES" })).toBeNull();
  const grupo = screen.getByRole("group", { name: "JOGADORES" });
  expect(grupo.getAttribute("tabindex")).toBe("-1");
});

test("sem conexão, ESCALAR e TIRAR DO JOGO travam com o motivo", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, { jogadores: [ANA], escalacao: [] });
  act(() => ws.fecharDoServidor(1006));
  const escalar = tecla("ESCALAR Ana");
  const tirar = tecla("TIRAR DO JOGO Ana");
  for (const t of [escalar, tirar]) expect(t.getAttribute("aria-disabled")).toBe("true");
  const motivo = document.getElementById(
    escalar.getAttribute("aria-describedby")?.split(" ").at(-1) ?? "",
  );
  expect(motivo?.textContent).toBe("Sem conexão com o servidor");
  await tocar("ESCALAR Ana");
  await tocar("TIRAR DO JOGO Ana");
  expect(comandos(ws)).toEqual([]);
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("ESCALAR é uma tecla só com aria-pressed e vira ✓ ESCALADO", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, { jogadores: [ANA, PEDRO], escalacao: ["p"] });
  const linhaAna = within(screen.getByRole("list", { name: "JOGADORES" })).getAllByRole(
    "listitem",
  )[0] as HTMLElement;
  // uma tecla de escalar e o TIRAR DO JOGO, sem o par REMOVER | ESCALADO
  expect(
    within(linhaAna)
      .getAllByRole("button")
      .map((b) => b.querySelector("[aria-hidden='true']")?.textContent ?? b.textContent),
  ).toEqual(["ESCALAR", "TIRAR DO JOGO"]);
  expect(tecla("ESCALAR Ana").getAttribute("aria-pressed")).toBe("false");
  expect(tecla("ESCALAR Pedro").getAttribute("aria-pressed")).toBe("true");
  expect(tecla("ESCALAR Pedro").querySelector("[aria-hidden='true']")?.textContent).toBe(
    "✓ ESCALADO",
  );
  // o nome vem do conteúdo, sem aria-label diferente do texto à vista
  expect(tecla("ESCALAR Pedro").hasAttribute("aria-label")).toBe(false);
});

test("o nome acessível fica ESCALAR Ana nos dois estados e o texto à vista é aria-hidden", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, { jogadores: [ANA], escalacao: [] });
  expect(screen.getByRole("button", { name: "ESCALAR Ana", pressed: false })).toBeDefined();
  receberRetrato(ws, { jogadores: [ANA], escalacao: ["a"] });
  const escalada = screen.getByRole("button", { name: "ESCALAR Ana", pressed: true });
  expect(escalada.querySelector("[aria-hidden='true']")?.textContent).toBe("✓ ESCALADO");
});

test("a tecla escalada não usa classe de cor da rodada", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, { jogadores: [ANA], escalacao: ["a"] });
  const classes = tecla("ESCALAR Ana").className;
  expect(classes).not.toMatch(/verde|amarelo|vermelho|dourado|azul/);
});

test("TIRAR DO JOGO abre a janela de hoje", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, { jogadores: [ANA], escalacao: [] });
  await tocar("TIRAR DO JOGO Ana");
  const janela = screen.getByRole("alertdialog");
  expect(within(janela).getByText("Tirar Ana do jogo?")).toBeDefined();
});

test("DO-19 · durante a rodada o rótulo é PRÓXIMA RODADA", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, { jogadores: [ANA, PEDRO], escalacao: ["a", "p"] });
  expect(screen.queryByText("PRÓXIMA RODADA")).toBeNull();
  receberRetrato(ws, {
    jogadores: [ANA, PEDRO],
    escalacao: ["a", "p"],
    rodada: {
      id: "r1",
      numero: 1,
      estado: "emAndamento",
      duracaoAmareloMs: 1500,
      escalados: ["a", "p"],
      respondeu: [],
      respostas: {},
      resultado: null,
      desempateDe: null,
    },
  });
  expect(screen.getByText("PRÓXIMA RODADA")).toBeDefined();
});

test("o foco depois de escalar usa focar", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, { jogadores: [ANA], escalacao: [], pedidos: [pedido("p", "Pedro")] });
  const foco = vi.spyOn(HTMLElement.prototype, "focus");
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "ACEITAR Pedro" }), { detail: 0 }),
  );
  receberRetrato(ws, { jogadores: [ANA, PEDRO], escalacao: [] });
  await waitFor(() => expect(document.activeElement).toBe(tecla("ESCALAR Pedro")));
  expect(foco).toHaveBeenLastCalledWith(expect.objectContaining({ preventScroll: true }));
  foco.mockRestore();
});

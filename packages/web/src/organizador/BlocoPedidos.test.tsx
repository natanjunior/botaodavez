import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import {
  comandos,
  desfazerMesa,
  montarMesa,
  pedido,
  prepararMesa,
  receberRecusa,
  receberRetrato,
} from "./mesaDeTeste.tsx";

const ANA = pedido("p-ana", "Ana");
const PEDRO = pedido("p-pedro", "Pedro");

const tocar = (nome: string) =>
  act(async () => fireEvent.click(screen.getByRole("button", { name: nome })));

beforeEach(prepararMesa);
afterEach(desfazerMesa);

test("CEN-06 · ACEITAR manda aceitar com o id", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, { pedidos: [ANA, PEDRO] });
  await tocar("ACEITAR Pedro");
  expect(comandos(ws)).toEqual([{ tipo: "aceitar", participacaoId: "p-pedro" }]);
});

test("CEN-62 · RECUSAR manda recusar sem confirmação", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, { pedidos: [ANA] });
  await tocar("RECUSAR Ana");
  expect(comandos(ws)).toEqual([{ tipo: "recusar", participacaoId: "p-ana" }]);
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("o número de pedidos vai no título", async () => {
  const ws = await montarMesa();
  receberRetrato(ws);
  expect(screen.queryByRole("heading", { name: /PEDIDOS PARA ENTRAR/ })).toBeNull();
  receberRetrato(ws, { pedidos: [ANA, PEDRO] });
  const titulo = screen.getByRole("heading", { name: "PEDIDOS PARA ENTRAR · 2" });
  const bloco = titulo.closest("section") as HTMLElement;
  const lista = within(bloco).getByRole("list");
  expect(within(lista).getAllByRole("listitem")).toHaveLength(2);
  expect(within(lista).getAllByText("Aguardando")).toHaveLength(2);
  receberRetrato(ws, { pedidos: [PEDRO] });
  expect(screen.getByRole("heading", { name: "PEDIDOS PARA ENTRAR · 1" })).toBeDefined();
});

test("pedidos ficam acima de JOGADORES", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, { pedidos: [ANA] });
  const pedidos = screen.getByRole("heading", { name: "PEDIDOS PARA ENTRAR · 1" });
  const jogadores = screen.getByRole("heading", { name: "JOGADORES" });
  expect(pedidos.compareDocumentPosition(jogadores) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
});

test("pedido novo é anunciado", async () => {
  const ws = await montarMesa();
  receberRetrato(ws);
  receberRetrato(ws, { pedidos: [ANA] });
  const anuncio = screen.getByText("Ana pediu para entrar");
  expect(anuncio.getAttribute("role")).toBe("status");
  // Quem já estava pedindo não é anunciado de novo.
  receberRetrato(ws, { pedidos: [ANA, PEDRO] });
  expect(anuncio.textContent).toBe("Pedro pediu para entrar");
  receberRetrato(ws, { pedidos: [PEDRO] });
  expect(anuncio.textContent).toBe("");
});

test("segundo ACEITAR com participacaoInexistente não mostra aviso", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, { pedidos: [ANA] });
  await tocar("ACEITAR Ana");
  await tocar("ACEITAR Ana");
  receberRecusa(ws, { codigo: "participacaoInexistente" });
  expect(comandos(ws)).toHaveLength(2);
  expect(screen.queryByText("Algo deu errado. Tenta de novo.")).toBeNull();
});

test("sem conexão, ACEITAR e RECUSAR travam com o motivo", async () => {
  const ws = await montarMesa();
  receberRetrato(ws, { pedidos: [ANA] });
  act(() => ws.fecharDoServidor(1006));
  const aceitar = screen.getByRole("button", { name: "ACEITAR Ana" });
  expect(aceitar.getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByRole("button", { name: "RECUSAR Ana" }).getAttribute("aria-disabled")).toBe(
    "true",
  );
  expect(aceitar.getAttribute("aria-describedby")).not.toBeNull();
  await tocar("ACEITAR Ana");
  expect(comandos(ws)).toEqual([]);
});

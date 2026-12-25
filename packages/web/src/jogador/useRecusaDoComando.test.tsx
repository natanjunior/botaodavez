import { act, renderHook } from "@testing-library/react";
import { expect, test } from "vitest";
import type { ErroContado, RecusaContada } from "../conexao/useJogo.ts";
import { useRecusaDoComando } from "./useRecusaDoComando.ts";

type Props = { recusa: RecusaContada | null; erro: ErroContado | null };

function montar(inicial: Props) {
  return renderHook((p: Props) => useRecusaDoComando(p.recusa, p.erro), {
    initialProps: inicial,
  });
}

const antiga: Props = {
  recusa: { codigo: "nomeEmUso", n: 1 },
  erro: { erro: "limite", n: 1 },
};
const nova: Props = {
  recusa: { codigo: "nomeEmUso", n: 2 },
  erro: { erro: "limite", n: 2 },
};

test("só mostra recusa que chegou depois do envio", () => {
  const { result, rerender } = montar(antiga);
  expect(result.current.recusa).toBeNull();
  expect(result.current.erro).toBeNull();
  act(() => result.current.marcarEnvio());
  expect(result.current.recusa).toBeNull();
  expect(result.current.erro).toBeNull();
  rerender(nova);
  expect(result.current.recusa).toEqual(nova.recusa);
  expect(result.current.erro).toEqual(nova.erro);
});

test("limpar esconde até o próximo envio", () => {
  const { result, rerender } = montar({ recusa: null, erro: null });
  act(() => result.current.marcarEnvio());
  rerender(antiga);
  act(() => result.current.limpar());
  expect(result.current.recusa).toBeNull();
  rerender(nova);
  expect(result.current.recusa).toBeNull();
  expect(result.current.erro).toBeNull();
  act(() => result.current.marcarEnvio());
  rerender({ recusa: { codigo: "nomeEmUso", n: 3 }, erro: nova.erro });
  expect(result.current.recusa?.n).toBe(3);
  expect(result.current.erro).toBeNull();
});

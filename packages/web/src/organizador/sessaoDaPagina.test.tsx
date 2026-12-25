import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { CHAVE_SESSAO } from "./constantesSessao.ts";
import type { EstadoSessao, Sessao } from "./sessao.ts";
import { sessaoDaPagina, trocarSessaoDaPagina, useSessao } from "./sessaoDaPagina.ts";

/** Sessão de mentira cujo estado o teste muda à mão. */
function sessaoFalsa(inicial: EstadoSessao) {
  let atual = inicial;
  const ouvintes = new Set<() => void>();
  const sessao: Sessao = {
    entrar: async () => "ok",
    sair: async () => {},
    jwt: async () => null,
    renovar: async () => null,
    estado: () => atual,
    assinar(ouvinte) {
      ouvintes.add(ouvinte);
      return () => ouvintes.delete(ouvinte);
    },
  };
  return {
    sessao,
    mudar(novo: EstadoSessao) {
      atual = novo;
      for (const ouvinte of [...ouvintes]) ouvinte();
    },
  };
}

function Mostrar() {
  const estado = useSessao();
  return <p>{estado.tipo === "com" ? `com ${estado.email}` : estado.tipo}</p>;
}

afterEach(() => {
  trocarSessaoDaPagina(null);
  localStorage.clear();
});

test("trocarSessaoDaPagina troca a instância da página", () => {
  const { sessao } = sessaoFalsa({ tipo: "sem" });
  trocarSessaoDaPagina(sessao);
  expect(sessaoDaPagina()).toBe(sessao);
  expect(sessaoDaPagina()).toBe(sessao);
});

test("useSessao muda quando a sessão some", () => {
  const falsa = sessaoFalsa({ tipo: "com", email: "o@x.com" });
  trocarSessaoDaPagina(falsa.sessao);
  render(<Mostrar />);
  expect(screen.getByText("com o@x.com")).toBeTruthy();
  act(() => falsa.mudar({ tipo: "sem" }));
  expect(screen.getByText("sem")).toBeTruthy();
});

test("SAIR em outra aba vira sem", () => {
  const falsa = sessaoFalsa({ tipo: "com", email: "o@x.com" });
  trocarSessaoDaPagina(falsa.sessao);
  render(<Mostrar />);
  expect(screen.getByText("com o@x.com")).toBeTruthy();

  // outra chave, ou a chave com valor: nada muda
  act(() => {
    window.dispatchEvent(new StorageEvent("storage", { key: "outra", newValue: null }));
    window.dispatchEvent(new StorageEvent("storage", { key: CHAVE_SESSAO, newValue: "{}" }));
  });
  expect(screen.getByText("com o@x.com")).toBeTruthy();

  act(() => {
    window.dispatchEvent(new StorageEvent("storage", { key: CHAVE_SESSAO, newValue: null }));
  });
  expect(screen.getByText("sem")).toBeTruthy();
});

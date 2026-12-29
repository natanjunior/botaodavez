import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { DadosAvatar } from "../componentes/avatar/estilos.ts";
import * as foco from "../componentes/foco.ts";
import type { ErroContado, RecusaContada } from "../conexao/useJogo.ts";
import { TelaEntrar } from "./TelaEntrar.tsx";
import { TrocarNome } from "./TrocarNome.tsx";

const AVATAR: DadosAvatar = { estilo: "fun-emoji", semente: "Ana" };

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
});

function montar(atual: { nome: string; avatar: DadosAvatar } = { nome: "Ana", avatar: AVATAR }) {
  const enviar = vi.fn(() => true);
  const aoPedir = vi.fn();
  const aoFechar = vi.fn();
  function bloco(recusa: RecusaContada | null, erro: ErroContado | null, nome = atual.nome) {
    return (
      <TrocarNome
        atual={{ ...atual, nome }}
        jogo={{ enviar, ultimaRecusa: recusa, ultimoErro: erro }}
        aoPedir={aoPedir}
        aoFechar={aoFechar}
      />
    );
  }
  const r = render(bloco(null, null));
  return {
    enviar,
    aoPedir,
    aoFechar,
    usuario: userEvent.setup(),
    responder(recusa: RecusaContada | null, erro: ErroContado | null = null) {
      r.rerender(bloco(recusa, erro));
    },
    /** O retrato trouxe outro nome meu. */
    retratoComNome(nome: string) {
      r.rerender(bloco(null, null, nome));
    },
    desmontar: r.unmount,
  };
}

const campoNome = () => screen.getByRole<HTMLInputElement>("textbox", { name: "NOME" });
const teclaSalvar = () => screen.getByRole("button", { name: "SALVAR" });

test("CEN-64 · SALVAR manda renomear e o bloco fica aberto", async () => {
  const { enviar, aoPedir, aoFechar, usuario } = montar();
  expect(screen.getByRole("heading", { name: "TROCAR NOME" })).toBeDefined();
  expect(campoNome().value).toBe("Ana");
  await usuario.clear(campoNome());
  await usuario.type(campoNome(), "Aninha ");
  await usuario.click(teclaSalvar());
  expect(enviar).toHaveBeenCalledWith({ tipo: "renomear", nome: "Aninha", avatar: AVATAR });
  expect(aoPedir).toHaveBeenCalledWith({ nome: "Aninha", avatar: AVATAR });
  expect(aoFechar).not.toHaveBeenCalled();
  expect(screen.getByRole("heading", { name: "TROCAR NOME" })).toBeDefined();
});

test("SALVAR com nome e avatar iguais aos atuais fecha sem mandar", async () => {
  const { enviar, aoPedir, aoFechar, usuario } = montar();
  await usuario.type(campoNome(), " ");
  expect(campoNome().value).toBe("Ana ");
  await usuario.click(teclaSalvar());
  expect(enviar).not.toHaveBeenCalled();
  expect(aoPedir).not.toHaveBeenCalled();
  expect(aoFechar).toHaveBeenCalledTimes(1);
});

test("só o avatar novo também manda renomear", async () => {
  const { enviar, usuario } = montar();
  const sugestao = screen
    .getAllByRole("radio")
    .find((r) => r.getAttribute("aria-checked") !== "true");
  if (sugestao === undefined) throw new Error("sem sugestão de avatar");
  await usuario.click(sugestao);
  await usuario.click(teclaSalvar());
  expect(enviar).toHaveBeenCalledTimes(1);
  const comando = enviar.mock.calls[0] as unknown as [{ nome: string; avatar: DadosAvatar }];
  expect(comando[0].nome).toBe("Ana");
  expect(comando[0].avatar).not.toEqual(AVATAR);
});

test("nomeEmUso aparece no campo", async () => {
  const { usuario, responder } = montar();
  await usuario.clear(campoNome());
  await usuario.type(campoNome(), "Pedro");
  await usuario.click(teclaSalvar());
  responder({ codigo: "nomeEmUso", n: 1 });
  expect(
    screen.getByText("Já tem alguém com o nome Pedro nesse jogo. Escolhe outro nome."),
  ).toBeDefined();
  expect(campoNome().getAttribute("aria-invalid")).toBe("true");
  // some ao editar
  await usuario.type(campoNome(), "o");
  expect(screen.queryByText(/Já tem alguém com o nome/)).toBeNull();
});

test("rodadaEmAndamento trava SALVAR com Dá para trocar depois desta rodada", async () => {
  const { usuario, responder } = montar();
  await usuario.clear(campoNome());
  await usuario.type(campoNome(), "Aninha");
  await usuario.click(teclaSalvar());
  responder({ codigo: "rodadaEmAndamento", n: 1 });
  expect(teclaSalvar().getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByText("Dá para trocar depois desta rodada")).toBeDefined();
});

test("SALVAR travada com o motivo do nome, como na entrada", async () => {
  const { enviar, usuario } = montar();
  await usuario.clear(campoNome());
  expect(teclaSalvar().getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByText("Escreve seu nome")).toBeDefined();
  await usuario.click(teclaSalvar());
  expect(enviar).not.toHaveBeenCalled();
});

test("CANCELAR chama aoFechar sem mandar nada", async () => {
  const { enviar, aoFechar, usuario } = montar();
  await usuario.click(screen.getByRole("button", { name: "CANCELAR" }));
  expect(aoFechar).toHaveBeenCalledTimes(1);
  expect(enviar).not.toHaveBeenCalled();
});

test("dentro do painel, VOLTAR no lugar de CANCELAR e o campo focado sem rolar", async () => {
  const focar = vi.spyOn(foco, "focar");
  const focus = vi.spyOn(HTMLElement.prototype, "focus");
  const aoFechar = vi.fn();
  render(
    <TrocarNome
      atual={{ nome: "Ana", avatar: AVATAR }}
      jogo={{ enviar: vi.fn(() => true), ultimaRecusa: null, ultimoErro: null }}
      aoPedir={vi.fn()}
      aoFechar={aoFechar}
      dentroDoPainel
    />,
  );
  expect(screen.queryByRole("button", { name: "CANCELAR" })).toBeNull();
  expect(focar).toHaveBeenCalledWith(campoNome());
  expect(document.activeElement).toBe(campoNome());
  expect(focus.mock.calls[0]?.[0]).toMatchObject({ preventScroll: true });
  await userEvent.setup().click(screen.getByRole("button", { name: "VOLTAR" }));
  expect(aoFechar).toHaveBeenCalledTimes(1);
});

test("recusa do renomear não aparece no formulário de entrar", async () => {
  const { usuario, responder, desmontar } = montar();
  await usuario.clear(campoNome());
  await usuario.type(campoNome(), "Pedro");
  await usuario.click(teclaSalvar());
  const recusa: RecusaContada = { codigo: "nomeEmUso", n: 1 };
  responder(recusa);
  expect(screen.getByText(/Já tem alguém com o nome Pedro/)).toBeDefined();
  desmontar();

  render(
    <TelaEntrar
      cabecalho={{ codigo: "K7M4Q", nomeJogo: "Natal 2026" }}
      motivo="saiu"
      jogo={{
        enviar: vi.fn(() => true),
        estado: "aberta",
        ultimaRecusa: recusa,
        ultimoErro: null,
      }}
      aoTrocarPessoa={vi.fn()}
      aoJogoEncerrado={vi.fn()}
    />,
  );
  expect(screen.getByRole("heading", { name: "ENTRAR NO JOGO · K7M4Q" })).toBeDefined();
  expect(screen.queryByText(/Já tem alguém com o nome/)).toBeNull();
});

test("SALVAR carregando até o retrato com o nome novo", async () => {
  const { enviar, usuario, retratoComNome } = montar();
  await usuario.clear(campoNome());
  await usuario.type(campoNome(), "Aninha");
  await usuario.click(teclaSalvar());
  expect(teclaSalvar().getAttribute("aria-busy")).toBe("true");
  // carregando não manda de novo, nem pelo Enter
  await usuario.type(campoNome(), "{Enter}");
  expect(enviar).toHaveBeenCalledTimes(1);
  retratoComNome("Aninha");
  expect(teclaSalvar().getAttribute("aria-busy")).toBeNull();
});

test("SALVAR solta a espera na recusa", async () => {
  const { usuario, responder } = montar();
  await usuario.clear(campoNome());
  await usuario.type(campoNome(), "Pedro");
  await usuario.click(teclaSalvar());
  responder({ codigo: "nomeEmUso", n: 1 });
  expect(teclaSalvar().getAttribute("aria-busy")).toBeNull();
  // editar esconde a recusa; a espera não volta
  await usuario.type(campoNome(), "o");
  expect(teclaSalvar().getAttribute("aria-busy")).toBeNull();
});

test("SALVAR solta a espera em 5 s", () => {
  vi.useFakeTimers();
  try {
    montar();
    fireEvent.change(campoNome(), { target: { value: "Aninha" } });
    fireEvent.click(teclaSalvar());
    act(() => {
      vi.advanceTimersByTime(4999);
    });
    expect(teclaSalvar().getAttribute("aria-busy")).toBe("true");
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(teclaSalvar().getAttribute("aria-busy")).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

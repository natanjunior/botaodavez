import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import type { ResultadoEntrar } from "./sessao.ts";
import { TelaLogin } from "./TelaLogin.tsx";

function montar(entrar: (email: string, senha: string) => Promise<ResultadoEntrar>) {
  const espiao = vi.fn(entrar);
  render(<TelaLogin sessao={{ entrar: espiao }} />);
  return espiao;
}

function tecla() {
  return screen.getByRole("button", { name: "ENTRAR" });
}

async function preencher(email = "o@x.com", senha = "segredo") {
  const usuario = userEvent.setup();
  if (email) await usuario.type(screen.getByLabelText("E-MAIL"), email);
  if (senha) await usuario.type(screen.getByLabelText("SENHA"), senha);
  return usuario;
}

test("ENTRAR travada com campo vazio", async () => {
  const entrar = montar(async () => "ok");
  expect(screen.getByRole("heading", { name: "ENTRAR COMO ORGANIZADOR" })).toBeDefined();
  expect(tecla().getAttribute("aria-disabled")).toBe("true");

  const usuario = await preencher("o@x.com", "");
  expect(tecla().getAttribute("aria-disabled")).toBe("true");
  await usuario.click(tecla());
  expect(entrar).not.toHaveBeenCalled();

  await usuario.type(screen.getByLabelText("SENHA"), "segredo");
  expect(tecla().getAttribute("aria-disabled")).toBeNull();
  await usuario.click(tecla());
  expect(entrar).toHaveBeenCalledWith("o@x.com", "segredo");
});

test("ENTRAR carregando enquanto espera", async () => {
  let responder: (r: ResultadoEntrar) => void = () => {};
  const entrar = montar(
    () =>
      new Promise<ResultadoEntrar>((r) => {
        responder = r;
      }),
  );
  const usuario = await preencher();
  await usuario.click(tecla());
  expect(tecla().getAttribute("aria-busy")).toBe("true");
  expect(tecla().getAttribute("aria-disabled")).toBe("true");

  // um segundo toque enquanto espera não manda de novo
  await usuario.click(tecla());
  expect(entrar).toHaveBeenCalledTimes(1);

  responder("credenciais");
  expect(await screen.findByText("E-mail ou senha não conferem.")).toBeDefined();
  expect(tecla().getAttribute("aria-busy")).toBeNull();
});

test.each([
  ["credenciais", "E-mail ou senha não conferem."],
  ["indisponivel", "Não deu para entrar agora. Tenta de novo em instantes."],
  ["limite", "Muitas tentativas. Espera um pouco e tenta de novo."],
] as const)(
  "credenciais, indisponível e limite mostram os textos (%s)",
  async (resultado, texto) => {
    montar(async () => resultado);
    const usuario = await preencher();
    await usuario.click(tecla());
    expect(await screen.findByText(texto)).toBeDefined();
  },
);

test("a ajuda diz que a conta é criada por quem cuida", () => {
  montar(async () => "ok");
  expect(screen.getByText("Não tem conta? Peça para quem cuida do Botão da Vez.")).toBeDefined();
  expect(screen.queryByText(/criar conta/i)).toBeNull();
});

test("Enter no campo de senha envia", async () => {
  const entrar = montar(async () => "ok");
  const usuario = await preencher();
  await usuario.type(screen.getByLabelText("SENHA"), "{Enter}");
  expect(entrar).toHaveBeenCalledWith("o@x.com", "segredo");
});

afterEach(() => {
  Reflect.deleteProperty(navigator, "onLine");
});

test("login offline trava ENTRAR com Sem internet", async () => {
  Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
  const entrar = montar(async () => "ok");
  const usuario = await preencher();
  await usuario.type(screen.getByLabelText("SENHA"), "{Enter}");
  await usuario.click(tecla());
  expect(tecla().getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByText("Sem internet", { selector: ".tecla-motivo" })).toBeDefined();
  expect(screen.getByText("Sem internet", { selector: ".aviso-texto" })).toBeDefined();
  expect(entrar).not.toHaveBeenCalled();

  act(() => {
    Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
    window.dispatchEvent(new Event("online"));
  });
  expect(tecla().getAttribute("aria-disabled")).toBeNull();
  expect(screen.queryByText("Sem internet", { selector: ".aviso-texto" })).toBeNull();
});

test.each(["organizador", "org@exemplo", "@exemplo.com", "a b@exemplo.com"])(
  "e-mail sem @ mostra o aviso e não chama entrar (%s)",
  async (email) => {
    const entrar = montar(async () => "ok");
    const usuario = await preencher(email);
    await usuario.click(tecla());
    expect(
      screen.getByText("Confere o e-mail: falta o @ ou o final.", { selector: ".aviso-texto" }),
    ).toBeDefined();
    expect(entrar).not.toHaveBeenCalled();
  },
);

test("o formulário do login tem noValidate", () => {
  montar(async () => "ok");
  expect(screen.getByLabelText("E-MAIL").closest("form")?.noValidate).toBe(true);
});

test("DO-25 · erro entre a senha e ENTRAR, e-mail inválido marca o campo", async () => {
  montar(async () => "ok");
  const usuario = await preencher("sem-arroba", "segredo");
  await usuario.click(tecla());
  const erro = screen.getByText("Confere o e-mail: falta o @ ou o final.", {
    selector: ".aviso-texto",
  });
  const senha = screen.getByLabelText("SENHA");
  expect(senha.compareDocumentPosition(erro) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(erro.compareDocumentPosition(tecla()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByLabelText("E-MAIL").getAttribute("aria-invalid")).toBe("true");
});

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { CampoTexto } from "./CampoTexto";
import * as foco from "./foco";

const descricao = (campo: HTMLElement) =>
  (campo.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent)
    .join(" ");

test("rótulo dá o nome e a ajuda descreve", async () => {
  const aoMudar = vi.fn();
  render(
    <CampoTexto
      rotulo="Nome"
      ajuda="Até 20 letras"
      maxLength={20}
      onChange={(evento) => aoMudar(evento.target.value)}
    />,
  );
  const campo = screen.getByRole("textbox", { name: "Nome" });
  expect(descricao(campo)).toBe("Até 20 letras");
  expect(campo.hasAttribute("aria-invalid")).toBe(false);
  expect(campo.getAttribute("maxlength")).toBe("20");
  await userEvent.type(campo, "A");
  expect(aoMudar).toHaveBeenCalledExactlyOnceWith("A");
});

test("CEN-12 · o erro toma o lugar da ajuda, sem perder a descrição de fora", () => {
  const erro = "Já tem uma Ana nesse jogo, escolhe outro nome";
  render(
    <>
      <p id="regra">Só um por pessoa</p>
      <CampoTexto rotulo="Nome" ajuda="Até 20 letras" erro={erro} aria-describedby="regra" />
    </>,
  );
  const campo = screen.getByRole("textbox", { name: "Nome" });
  expect(campo.getAttribute("aria-invalid")).toBe("true");
  expect(descricao(campo)).toBe(`Só um por pessoa ${erro}`);
  expect(screen.queryByText("Até 20 letras")).toBeNull();
});

test("e-mail abre o teclado certo e não ganha maiúscula", () => {
  render(<CampoTexto rotulo="E-mail" tipo="email" />);
  const campo = screen.getByRole("textbox", { name: "E-mail" });
  expect(campo.getAttribute("type")).toBe("email");
  expect(campo.getAttribute("autocapitalize")).toBe("none");
});

function Senha() {
  const [senha, setSenha] = useState("");
  return (
    <CampoTexto
      rotulo="Senha"
      tipo="password"
      value={senha}
      onChange={(evento) => setSenha(evento.target.value)}
    />
  );
}

test("senha mostra e esconde sem perder o texto nem o foco", async () => {
  render(<Senha />);
  const campo = screen.getByLabelText<HTMLInputElement>("Senha");
  expect(campo.type).toBe("password");
  await userEvent.type(campo, "peru2026");
  campo.setSelectionRange(4, 4);
  await userEvent.click(screen.getByRole("button", { name: "Mostrar senha" }));
  expect(screen.getByLabelText("Senha")).toBe(campo);
  expect(campo.type).toBe("text");
  expect(campo.value).toBe("peru2026");
  expect(document.activeElement).toBe(campo);
  expect(campo.selectionStart).toBe(4);
  await userEvent.click(screen.getByRole("button", { name: "Esconder senha" }));
  expect(campo.type).toBe("password");
  expect(campo.value).toBe("peru2026");
  expect(document.activeElement).toBe(campo);
});

test("senha: quem já voltou a digitar não tem o cursor puxado de volta", async () => {
  // Aparelho lento: o próximo quadro só chega depois das teclas.
  const quadros: FrameRequestCallback[] = [];
  const adiar = vi.spyOn(window, "requestAnimationFrame").mockImplementation((quadro) => {
    quadros.push(quadro);
    return quadros.length;
  });
  render(<Senha />);
  const campo = screen.getByLabelText<HTMLInputElement>("Senha");
  await userEvent.type(campo, "peru");
  await userEvent.click(screen.getByRole("button", { name: "Mostrar senha" }));
  await userEvent.keyboard("20");
  for (const quadro of quadros) quadro(0);
  await userEvent.keyboard("26");
  adiar.mockRestore();
  expect(campo.value).toBe("peru2026");
});

test("pelo teclado, o foco continua na tecla de mostrar a senha", async () => {
  render(<Senha />);
  await userEvent.tab();
  await userEvent.tab();
  await userEvent.keyboard("{Enter}");
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Esconder senha" }));
});

test("senha travada trava também a tecla de mostrar", () => {
  render(<CampoTexto rotulo="Senha" tipo="password" disabled />);
  expect(screen.getByRole<HTMLButtonElement>("button").disabled).toBe(true);
});

test("sem erro, vale o aria-invalid de quem usa; com erro, é sempre inválido", () => {
  const { rerender } = render(<CampoTexto rotulo="Nome" aria-invalid />);
  const campo = screen.getByRole("textbox");
  expect(campo.getAttribute("aria-invalid")).toBe("true");
  rerender(<CampoTexto rotulo="Nome" aria-invalid={false} erro="Falta o nome" />);
  expect(campo.getAttribute("aria-invalid")).toBe("true");
});

test("o foco do campo passa pelo focar", async () => {
  const focar = vi.spyOn(foco, "focar");
  render(<Senha />);
  const campo = screen.getByLabelText<HTMLInputElement>("Senha");
  await userEvent.type(campo, "peru");
  await userEvent.click(screen.getByRole("button", { name: "Mostrar senha" }));
  expect(focar).toHaveBeenCalledWith(campo);
  expect(document.activeElement).toBe(campo);
  focar.mockRestore();
});

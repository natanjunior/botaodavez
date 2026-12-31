import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { Tecla } from "./Tecla";
import { TeclaIcone } from "./TeclaIcone";
import { TextoFixo } from "./TextoFixo";

test("tecla responde a clique e teclado, e desabilitada não responde", async () => {
  const aoClicar = vi.fn();
  const { rerender } = render(<Tecla onClick={aoClicar}>JOGAR</Tecla>);
  const tecla = screen.getByRole("button", { name: "JOGAR" });
  expect(tecla.getAttribute("type")).toBe("button");
  expect(tecla.hasAttribute("aria-disabled")).toBe(false);
  await userEvent.click(tecla);
  await userEvent.keyboard(" ");
  expect(aoClicar).toHaveBeenCalledTimes(2);
  rerender(
    <Tecla onClick={aoClicar} disabled>
      JOGAR
    </Tecla>,
  );
  await userEvent.click(tecla);
  expect(aoClicar).toHaveBeenCalledTimes(2);
});

test("o clique põe o foco na tecla antes de avisar, sem rolar a página", () => {
  const focar = vi.spyOn(HTMLElement.prototype, "focus");
  let emFoco: Element | null = null;
  render(
    <Tecla
      onClick={() => {
        emFoco = document.activeElement;
      }}
    >
      SAIR
    </Tecla>,
  );
  const tecla = screen.getByRole("button", { name: "SAIR" });
  // O evento avulso não foca sozinho, como o toque no Safari.
  fireEvent.click(tecla, { detail: 1 });
  expect(emFoco).toBe(tecla);
  expect(focar).toHaveBeenCalledWith({ preventScroll: true });
  focar.mockRestore();
});

test("travada com motivo: recebe foco, explica e não dispara", async () => {
  const aoClicar = vi.fn();
  render(
    <Tecla motivo="Escale pelo menos 2 jogadores" onClick={aoClicar}>
      JOGAR
    </Tecla>,
  );
  const tecla = screen.getByRole("button", { name: "JOGAR" });
  await userEvent.click(tecla);
  await userEvent.tab({ shift: true });
  await userEvent.tab();
  await userEvent.keyboard("{Enter}");
  expect(aoClicar).not.toHaveBeenCalled();
  expect(tecla.getAttribute("aria-disabled")).toBe("true");
  expect(tecla).toBe(document.activeElement);
  expect(document.getElementById(tecla.getAttribute("aria-describedby") ?? "")?.textContent).toBe(
    "Escale pelo menos 2 jogadores",
  );
});

test("o motivo se soma à descrição que a tecla já tinha", () => {
  render(
    <>
      <p id="regra">De 2 a 20 jogadores</p>
      <Tecla motivo="Falta 1 jogador" aria-describedby="regra">
        JOGAR
      </Tecla>
    </>,
  );
  const ids = screen.getByRole("button").getAttribute("aria-describedby")?.split(" ") ?? [];
  expect(ids.map((id) => document.getElementById(id)?.textContent)).toEqual([
    "De 2 a 20 jogadores",
    "Falta 1 jogador",
  ]);
});

test("destravar mantém o mesmo botão e o foco", async () => {
  const aoClicar = vi.fn();
  const { rerender } = render(
    <Tecla motivo="Falta 1 jogador" onClick={aoClicar}>
      JOGAR
    </Tecla>,
  );
  const tecla = screen.getByRole("button", { name: "JOGAR" });
  await userEvent.tab();
  rerender(<Tecla onClick={aoClicar}>JOGAR</Tecla>);
  expect(screen.getByRole("button", { name: "JOGAR" })).toBe(tecla);
  expect(document.activeElement).toBe(tecla);
  expect(tecla.hasAttribute("aria-disabled")).toBe(false);
  expect(tecla.hasAttribute("aria-describedby")).toBe(false);
  await userEvent.keyboard("{Enter}");
  expect(aoClicar).toHaveBeenCalledTimes(1);
});

test.each([
  ["motivo", { motivo: "Falta o e-mail" }],
  ["carregando", { carregando: true }],
  ["aria-disabled", { "aria-disabled": true }],
])("travada com %s não envia o formulário", async (_nome, trava) => {
  const aoEnviar = vi.fn((evento: { preventDefault: () => void }) => evento.preventDefault());
  const formulario = (props: object) => (
    <form onSubmit={aoEnviar}>
      <Tecla type="submit" {...props}>
        ENTRAR
      </Tecla>
    </form>
  );
  const { rerender } = render(formulario(trava));
  await userEvent.click(screen.getByRole("button", { name: "ENTRAR" }));
  expect(aoEnviar).not.toHaveBeenCalled();
  rerender(formulario({}));
  await userEvent.click(screen.getByRole("button", { name: "ENTRAR" }));
  expect(aoEnviar).toHaveBeenCalledTimes(1);
});

test.each([
  ["livre", {}, 1],
  ["travada", { motivo: "Falta o e-mail" }, 0],
])("Enter no campo não tira o foco dele, com a tecla %s", (_nome, props, envios) => {
  const aoEnviar = vi.fn((evento: { preventDefault: () => void }) => evento.preventDefault());
  render(
    <form onSubmit={aoEnviar}>
      <input aria-label="E-mail" />
      <Tecla type="submit" {...props}>
        ENTRAR
      </Tecla>
    </form>,
  );
  const campo = screen.getByRole("textbox");
  const tecla = screen.getByRole("button", { name: "ENTRAR" });
  campo.focus();
  // No Enter, o navegador clica na tecla de envio com detail 0.
  fireEvent.click(tecla, { detail: 0 });
  expect(document.activeElement).toBe(campo);
  expect(aoEnviar).toHaveBeenCalledTimes(envios);
  fireEvent.click(tecla, { detail: 1 });
  expect(document.activeElement).toBe(tecla);
});

test("carregando: aria-busy, mantém o nome e não dispara", async () => {
  const aoClicar = vi.fn();
  render(
    <Tecla carregando onClick={aoClicar}>
      ENTRAR
    </Tecla>,
  );
  const tecla = screen.getByRole("button", { name: "ENTRAR" });
  expect(tecla.getAttribute("aria-busy")).toBe("true");
  await userEvent.click(tecla);
  expect(aoClicar).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(tecla);
});

test("pressionada é só visual: não inventa atributo ARIA", () => {
  render(<Tecla pressionada>SOM</Tecla>);
  const tecla = screen.getByRole("button", { name: "SOM" });
  expect(tecla.classList.contains("tecla-pressionada")).toBe(true);
  expect(tecla.hasAttribute("aria-pressed")).toBe(false);
});

test("tecla de superfície usa a cor da superfície e a classe própria", () => {
  render(<Tecla cor="superficie">SOBRE</Tecla>);
  const tecla = screen.getByRole("button", { name: "SOBRE" });
  expect(tecla.classList.contains("tecla-superficie")).toBe(true);
});

test("tecla de ícone tem nome acessível", async () => {
  const aoClicar = vi.fn();
  render(<TeclaIcone icone="copiar" rotulo="Copiar código" onClick={aoClicar} />);
  const tecla = screen.getByRole("button", { name: "Copiar código" });
  expect(tecla.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  await userEvent.click(tecla);
  expect(aoClicar).toHaveBeenCalledTimes(1);
});

test("texto fixo só lê a opção atual", () => {
  const { container, rerender } = render(
    <Tecla>
      <TextoFixo opcoes={["ESCALAR", "REMOVER"]} atual="REMOVER" />
    </Tecla>,
  );
  const lido = () =>
    [...container.querySelectorAll(".texto-fixo > :not([aria-hidden='true'])")].map(
      (opcao) => opcao.textContent,
    );
  expect(screen.getByRole("button", { name: "REMOVER" })).toBeTruthy();
  expect(lido()).toEqual(["REMOVER"]);
  expect(container.querySelector("[aria-hidden='true']")?.textContent).toBe("ESCALAR");
  // Texto fora da lista não pode sumir da tela.
  rerender(<TextoFixo opcoes={["ESCALAR", "REMOVER"]} atual="AGUARDE" />);
  expect(lido()).toEqual(["AGUARDE"]);
});

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import * as foco from "./foco";
import { type CorTecla, Tecla } from "./Tecla";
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
  expect(focar).toHaveBeenCalledWith({ preventScroll: true, focusVisible: false });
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

const TODAS_AS_CORES: readonly CorTecla[] = [
  "laranja",
  "preta",
  "cinzaEscura",
  "cinzaClara",
  "branca",
  "perigo",
];

test.each(TODAS_AS_CORES)(
  "tecla travada tem a classe de travada e o motivo embaixo em qualquer cor: %s",
  (cor) => {
    const { container } = render(
      <Tecla cor={cor} motivo="Dá para sair depois desta rodada">
        SAIR
      </Tecla>,
    );
    const tecla = screen.getByRole("button", { name: "SAIR" });
    expect(tecla.classList.contains("tecla-travada")).toBe(true);
    expect(tecla.getAttribute("aria-disabled")).toBe("true");
    const motivo = container.querySelector(".tecla-motivo");
    expect(motivo?.textContent).toBe("Dá para sair depois desta rodada");
    // Embaixo: logo depois do botão.
    expect(tecla.nextElementSibling).toBe(motivo);
  },
);

test("travada sem motivo também tem a classe; carregando e livre não", () => {
  const { rerender } = render(<Tecla disabled>EDITAR</Tecla>);
  const tecla = () => screen.getByRole("button", { name: "EDITAR" });
  expect(tecla().classList.contains("tecla-travada")).toBe(true);
  rerender(<Tecla aria-disabled>EDITAR</Tecla>);
  expect(tecla().classList.contains("tecla-travada")).toBe(true);
  rerender(<Tecla carregando>EDITAR</Tecla>);
  expect(tecla().classList.contains("tecla-travada")).toBe(false);
  rerender(<Tecla>EDITAR</Tecla>);
  expect(tecla().classList.contains("tecla-travada")).toBe(false);
});

test("cor perigo tem a classe tecla-perigo", () => {
  render(<Tecla cor="perigo">ENCERRAR JOGO</Tecla>);
  const tecla = screen.getByRole("button", { name: "ENCERRAR JOGO" });
  expect(tecla.classList.contains("tecla-perigo")).toBe(true);
  expect(tecla.classList.contains("tecla-laranja")).toBe(false);
});

function Alternancia() {
  const [ligada, setLigada] = useState(false);
  return (
    <Tecla pressionada={ligada} aria-pressed={ligada} onClick={() => setLigada(!ligada)}>
      SOM
    </Tecla>
  );
}

test("pressionada tem aria-pressed=true", async () => {
  render(<Alternancia />);
  const tecla = screen.getByRole("button", { name: "SOM", pressed: false });
  expect(tecla.classList.contains("tecla-pressionada")).toBe(false);
  await userEvent.click(tecla);
  expect(screen.getByRole("button", { name: "SOM", pressed: true })).toBe(tecla);
  expect(tecla.getAttribute("aria-pressed")).toBe("true");
  expect(tecla.classList.contains("tecla-pressionada")).toBe(true);
  // Afundada nunca pinta de cor da rodada: só a cor da própria tecla.
  expect(
    [...tecla.classList].filter((classe) => /amarelo|verde|vermelho|dourado|azul/.test(classe)),
  ).toEqual([]);
});

test("aria-label passado vira o nome acessível com aria-pressed", () => {
  render(
    <Tecla cor="cinzaClara" pressionada aria-pressed aria-label="ESCALAR Ana">
      <span aria-hidden="true">✓ ESCALADO</span>
    </Tecla>,
  );
  const tecla = screen.getByRole("button", { name: "ESCALAR Ana", pressed: true });
  expect(tecla.classList.contains("tecla-pressionada")).toBe(true);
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

test("o foco no toque passa pelo focar", () => {
  const focar = vi.spyOn(foco, "focar");
  render(<Tecla>SAIR</Tecla>);
  const tecla = screen.getByRole("button", { name: "SAIR" });
  fireEvent.click(tecla, { detail: 1 });
  expect(focar).toHaveBeenCalledWith(tecla);
  // O Enter num campo clica na tecla de envio (detail 0): o foco fica onde está.
  focar.mockClear();
  fireEvent.click(tecla, { detail: 0 });
  expect(focar).not.toHaveBeenCalled();
  focar.mockRestore();
});

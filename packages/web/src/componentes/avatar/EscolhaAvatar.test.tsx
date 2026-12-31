import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef, useState } from "react";
import { expect, test, vi } from "vitest";
import { SEMENTES_SUGERIDAS } from "../../jogador/avatarInicial";
import { EscolhaAvatar } from "./EscolhaAvatar";
import type { DadosAvatar } from "./estilos";

const SEMENTES = SEMENTES_SUGERIDAS;

type Props = { semente: string; estilo: string; aoMudar: (d: DadosAvatar) => void };

/** Com o valor guardado em volta, como nas duas telas. */
function Tela({ semente, estilo, aoMudar }: Props) {
  const [valor, setValor] = useState({ estilo, semente });
  const sorteios = useRef(0);
  return (
    <EscolhaAvatar
      valor={valor}
      sementes={SEMENTES}
      onMudar={(novo) => {
        setValor(novo);
        aoMudar(novo);
      }}
      sortear={() => `nova${++sorteios.current}`}
    />
  );
}

const montar = (semente: string, aoMudar = vi.fn(), estilo = "fun-emoji") =>
  render(<Tela semente={semente} estilo={estilo} aoMudar={aoMudar} />);

const opcoes = () => screen.getAllByRole<HTMLButtonElement>("radio").map((r) => r.value);
const teclaSortear = () => screen.getByRole("button", { name: "Sortear outro avatar" });

test("a grade tem 11 avatares e SORTEAR na 12ª casa", () => {
  montar("Pipoca");
  const grade = screen.getByRole("group", { name: "AVATAR" });
  const teclas = [...grade.querySelectorAll("button")];
  expect(teclas).toHaveLength(12);
  expect(opcoes()).toHaveLength(11);
  expect(new Set(opcoes()).size).toBe(11);
  expect(teclas[11]).toBe(teclaSortear());
  expect(teclaSortear().classList.contains("tecla-preta")).toBe(true);
  expect(screen.getByRole("radiogroup").contains(teclaSortear())).toBe(false);
  expect(teclaSortear().querySelector("svg")).not.toBeNull();
});

test("cada avatar da grade tem nome", async () => {
  const aoMudar = vi.fn();
  montar("Pipoca", aoMudar);
  await userEvent.click(screen.getByRole("radio", { name: "Avatar 3" }));
  expect(aoMudar).toHaveBeenCalledExactlyOnceWith({ estilo: "fun-emoji", semente: SEMENTES[2] });
});

test("o escolhido fica afundado", async () => {
  montar("Pipoca");
  await userEvent.click(screen.getByRole("radio", { name: "Avatar 2" }));
  const afundadas = screen
    .getAllByRole("radio")
    .filter((r) => r.classList.contains("tecla-pressionada"));
  expect(afundadas).toEqual([screen.getByRole("radio", { checked: true })]);
  expect(afundadas[0]?.getAttribute("aria-label")).toBe("Avatar 2");
});

test("SORTEAR põe o sorteado na 1ª casa e escolhe ele", async () => {
  const aoMudar = vi.fn();
  montar("Jujuba", aoMudar, "bottts");
  const antes = opcoes();
  await userEvent.click(teclaSortear());
  expect(aoMudar).toHaveBeenCalledExactlyOnceWith({ estilo: "fun-emoji", semente: "nova1" });
  expect(opcoes()).toEqual(["nova1", ...antes.slice(1)]);
  expect(screen.getByRole("radio", { checked: true }).getAttribute("value")).toBe("nova1");
  // escolher outro não tira o sorteado da 1ª casa
  await userEvent.click(screen.getByRole("radio", { name: "Avatar 4" }));
  expect(opcoes()).toEqual(["nova1", ...antes.slice(1)]);
  await userEvent.click(teclaSortear());
  expect(opcoes()).toEqual(["nova2", ...antes.slice(1)]);
});

test("avatar de fora da grade entra na 1ª casa, já escolhido", () => {
  montar("guardada");
  expect(opcoes()).toEqual(["guardada", ...SEMENTES.slice(1)]);
  expect(screen.getByRole("radio", { checked: true }).getAttribute("value")).toBe("guardada");
});

test("não tem o avatar grande nem o crédito", () => {
  const { container } = montar("Pipoca");
  expect(container.querySelector(".avatar-escolhido")).toBeNull();
  expect(screen.queryByRole("link")).toBeNull();
  expect(container.textContent).not.toContain("Adaptado de");
});

test("sortear avisa o leitor de tela, também na segunda vez", async () => {
  montar("Pipoca");
  const aviso = screen.getByRole("status");
  expect(aviso.textContent).toBe("");
  const sortear = teclaSortear();
  await userEvent.click(sortear);
  const primeiro = aviso.textContent;
  expect(primeiro?.trim()).toBe("Novo avatar sorteado");
  // Texto igual não é anunciado de novo: alguma coisa nele tem de mudar.
  await userEvent.click(sortear);
  expect(aviso.textContent?.trim()).toBe("Novo avatar sorteado");
  expect(aviso.textContent).not.toBe(primeiro);
});

test("o desenho mede 44 px, para os cantos não serem cortados em 360 px", () => {
  montar("Pipoca");
  for (const radio of screen.getAllByRole("radio")) {
    expect(radio.querySelector<HTMLElement>(".avatar")?.style.width).toBe("44px");
  }
});

import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { BotaoRodada } from "./BotaoRodada";

const TABELA = [
  ["espera", "AGUARDE", null],
  ["amarelo", "ESPERA", "mao"],
  ["verde", "JÁ!", "seta"],
  ["apertou", "APERTOU", "certo"],
  ["queimou", "QUEIMOU!", "x"],
  ["venceu", "VOCÊ GANHOU!", "estrela"],
  ["perdeu", "PERDEU", null],
  ["naoApertou", "NÃO APERTOU", "relogio"],
] as const;

const PONTEIRO = { isPrimary: true, button: 0 };

test.each(TABELA)("CEN-58 · %s mostra %s e o símbolo %s", (estado, texto, simbolo) => {
  const { container } = render(<BotaoRodada estado={estado} />);
  expect(screen.getByRole("button", { name: texto })).toBeDefined();
  expect(container.querySelector("[data-simbolo]")?.getAttribute("data-simbolo") ?? null).toBe(
    simbolo,
  );
});

test("CEN-58 · só amarelo e verde têm anel, com formas diferentes", () => {
  const aneis = TABELA.map(([estado]) => {
    const { container, unmount } = render(<BotaoRodada estado={estado} />);
    const anel = container.querySelector("[data-anel]")?.getAttribute("data-anel") ?? null;
    unmount();
    return [estado, anel];
  });
  expect(aneis.filter(([, anel]) => anel !== null)).toEqual([
    ["amarelo", "tracejado"],
    ["verde", "cheio"],
  ]);
});

test.each(["amarelo", "verde"] as const)("CEN-34 · em %s responde no pointerdown", (estado) => {
  const aoApertar = vi.fn();
  render(<BotaoRodada estado={estado} onApertar={aoApertar} />);
  fireEvent.pointerDown(screen.getByRole("button"), PONTEIRO);
  expect(aoApertar).toHaveBeenCalledExactlyOnceWith(expect.any(Number));
});

test.each(["espera", "apertou", "queimou", "venceu", "perdeu", "naoApertou"] as const)(
  "nos outros estados apertar não faz nada: %s",
  (estado) => {
    const aoApertar = vi.fn();
    render(<BotaoRodada estado={estado} onApertar={aoApertar} />);
    const botao = screen.getByRole("button");
    fireEvent.pointerDown(botao, PONTEIRO);
    fireEvent.keyDown(botao, { key: " " });
    fireEvent.keyDown(botao, { key: "Enter" });
    expect(aoApertar).not.toHaveBeenCalled();
    expect(botao.getAttribute("aria-disabled")).toBe("true");
  },
);

test("segundo dedo e botão direito são ignorados", () => {
  const aoApertar = vi.fn();
  render(<BotaoRodada estado="verde" onApertar={aoApertar} />);
  const botao = screen.getByRole("button");
  fireEvent.pointerDown(botao, { isPrimary: false, button: 0 });
  fireEvent.pointerDown(botao, { isPrimary: true, button: 2 });
  expect(aoApertar).not.toHaveBeenCalled();
});

test.each([
  ["espaço", " "],
  ["Enter", "Enter"],
])("segurar %s conta uma vez", (_nome, key) => {
  const aoApertar = vi.fn();
  render(<BotaoRodada estado="verde" onApertar={aoApertar} />);
  const botao = screen.getByRole("button");
  fireEvent.keyDown(botao, { key });
  fireEvent.keyDown(botao, { key, repeat: true });
  fireEvent.keyDown(botao, { key, repeat: true });
  expect(aoApertar).toHaveBeenCalledExactlyOnceWith(expect.any(Number));
});

test("outras teclas não contam", () => {
  const aoApertar = vi.fn();
  render(<BotaoRodada estado="verde" onApertar={aoApertar} />);
  fireEvent.keyDown(screen.getByRole("button"), { key: "a" });
  expect(aoApertar).not.toHaveBeenCalled();
});

test("pointerdown seguido de click não conta duas vezes", () => {
  const aoApertar = vi.fn();
  render(<BotaoRodada estado="verde" onApertar={aoApertar} />);
  const botao = screen.getByRole("button");
  fireEvent.pointerDown(botao, PONTEIRO);
  fireEvent.pointerUp(botao, PONTEIRO);
  fireEvent.click(botao);
  expect(aoApertar).toHaveBeenCalledTimes(1);
});

test("espaço não rola a página, nem na repetição nem fora da vez", () => {
  const { rerender } = render(<BotaoRodada estado="verde" />);
  const botao = screen.getByRole("button");
  expect(fireEvent.keyDown(botao, { key: " ", repeat: true })).toBe(false);
  rerender(<BotaoRodada estado="apertou" />);
  expect(fireEvent.keyDown(botao, { key: " " })).toBe(false);
});

test("menu de contexto fica bloqueado", () => {
  render(<BotaoRodada estado="verde" />);
  const botao = screen.getByRole("button");
  const evento = createEvent.contextMenu(botao);
  fireEvent(botao, evento);
  expect(evento.defaultPrevented).toBe(true);
});

test("a região viva fica fora do botão e acompanha só o texto do estado", () => {
  const { container, rerender } = render(<BotaoRodada estado="amarelo" />);
  const regiao = container.querySelector('[aria-live="assertive"]');
  expect(regiao?.closest("button")).toBeNull();
  expect(regiao?.textContent).toBe("ESPERA");
  rerender(<BotaoRodada estado="verde" />);
  expect(container.querySelector('[aria-live="assertive"]')).toBe(regiao);
  expect(regiao?.textContent).toBe("JÁ!");
});

test("rotulo troca o texto no botão e na região viva", () => {
  const { container } = render(<BotaoRodada estado="espera" rotulo="PRONTO?" />);
  expect(screen.getByRole("button", { name: "PRONTO?" })).toBeDefined();
  expect(container.querySelector("[aria-live]")?.textContent).toBe("PRONTO?");
  expect(container.textContent).not.toContain("AGUARDE");
});

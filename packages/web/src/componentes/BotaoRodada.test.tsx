import { createEvent, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { BotaoRodada, type EstadoBotao } from "./BotaoRodada";

const TABELA = [
  ["espera", "AGUARDE", "pausa"],
  ["amarelo", "ESPERA", "mao"],
  ["verde", "JÁ!", "seta"],
  ["apertou", "APERTOU", "certo"],
  ["queimou", "QUEIMOU!", "x"],
  ["venceu", "VOCÊ GANHOU!", "estrela"],
  ["perdeu", "PERDEU", "bandeira"],
  ["naoApertou", "NÃO APERTOU", "relogio"],
] as const;

const PONTEIRO = { isPrimary: true, button: 0 };

describe.each(["A", "B", "C", "D"] as const)("variação %s", (variacao) => {
  test("diz qual é e onde a luz acende", () => {
    render(<BotaoRodada variacao={variacao} estado="verde" />);
    const botao = screen.getByRole("button");
    expect(botao.getAttribute("data-variacao")).toBe(variacao);
    expect(botao.getAttribute("data-luz")).toBe(variacao === "C" ? "anel" : "tampa");
    // O anel aceso fica em volta da tampa na C; nas outras é impresso nela.
    expect(botao.querySelector("[data-anel]")?.closest(".botao-rodada-tampa") === null).toBe(
      variacao === "C",
    );
  });

  test.each(TABELA)("CEN-58 · %s mostra %s e o símbolo %s", (estado, texto, simbolo) => {
    const { container } = render(<BotaoRodada variacao={variacao} estado={estado} />);
    expect(screen.getByRole("button", { name: texto })).toBeDefined();
    expect(container.querySelector("[data-simbolo]")?.getAttribute("data-simbolo")).toBe(simbolo);
  });

  test("CEN-58 · só amarelo e verde têm anel, com formas diferentes", () => {
    const aneis = TABELA.map(([estado]) => {
      const { container, unmount } = render(<BotaoRodada variacao={variacao} estado={estado} />);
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
    render(<BotaoRodada variacao={variacao} estado={estado} onApertar={aoApertar} />);
    fireEvent.pointerDown(screen.getByRole("button"), PONTEIRO);
    expect(aoApertar).toHaveBeenCalledExactlyOnceWith(expect.any(Number));
  });

  test.each(["espera", "apertou", "queimou", "venceu", "perdeu", "naoApertou"] as const)(
    "nos outros estados apertar não faz nada: %s",
    (estado) => {
      const aoApertar = vi.fn();
      render(<BotaoRodada variacao={variacao} estado={estado} onApertar={aoApertar} />);
      const botao = screen.getByRole("button");
      fireEvent.pointerDown(botao, PONTEIRO);
      fireEvent.keyDown(botao, { key: " " });
      fireEvent.keyDown(botao, { key: "Enter" });
      expect(aoApertar).not.toHaveBeenCalled();
      expect(botao.getAttribute("aria-disabled")).toBe("true");
    },
  );

  test.each(["amarelo", "verde"] as const)(
    "em %s vale o primeiro toque, de qualquer dedo, e só ele",
    (estado) => {
      const aoApertar = vi.fn();
      render(<BotaoRodada variacao={variacao} estado={estado} onApertar={aoApertar} />);
      const botao = screen.getByRole("button");
      // O primeiro dedo da tela pode estar parado fora do botão.
      fireEvent.pointerDown(botao, { isPrimary: false, button: 0, pointerId: 2 });
      expect(aoApertar).toHaveBeenCalledTimes(1);
      // O estado ainda não mudou, e outro dedo ou tecla já chegou.
      fireEvent.pointerDown(botao, { isPrimary: true, button: 0, pointerId: 3 });
      fireEvent.keyDown(botao, { key: " " });
      expect(aoApertar).toHaveBeenCalledTimes(1);
    },
  );

  test("botão direito não conta nem gasta a vez", () => {
    const aoApertar = vi.fn();
    render(<BotaoRodada variacao={variacao} estado="verde" onApertar={aoApertar} />);
    const botao = screen.getByRole("button");
    fireEvent.pointerDown(botao, { isPrimary: true, button: 2 });
    expect(aoApertar).not.toHaveBeenCalled();
    fireEvent.pointerDown(botao, PONTEIRO);
    expect(aoApertar).toHaveBeenCalledTimes(1);
  });

  test.each([
    ["espaço", " "],
    ["Enter", "Enter"],
  ])("segurar %s conta uma vez", (_nome, key) => {
    const aoApertar = vi.fn();
    render(<BotaoRodada variacao={variacao} estado="verde" onApertar={aoApertar} />);
    const botao = screen.getByRole("button");
    fireEvent.keyDown(botao, { key });
    fireEvent.keyDown(botao, { key, repeat: true });
    fireEvent.keyDown(botao, { key, repeat: true });
    expect(aoApertar).toHaveBeenCalledExactlyOnceWith(expect.any(Number));
  });

  test("outras teclas não contam", () => {
    const aoApertar = vi.fn();
    render(<BotaoRodada variacao={variacao} estado="verde" onApertar={aoApertar} />);
    fireEvent.keyDown(screen.getByRole("button"), { key: "a" });
    expect(aoApertar).not.toHaveBeenCalled();
  });

  test("pointerdown seguido de click não conta duas vezes", () => {
    const aoApertar = vi.fn();
    render(<BotaoRodada variacao={variacao} estado="verde" onApertar={aoApertar} />);
    const botao = screen.getByRole("button");
    fireEvent.pointerDown(botao, PONTEIRO);
    fireEvent.pointerUp(botao, PONTEIRO);
    fireEvent.click(botao);
    expect(aoApertar).toHaveBeenCalledTimes(1);
  });

  test("espaço não rola a página, nem na repetição nem fora da vez", () => {
    const { rerender } = render(<BotaoRodada variacao={variacao} estado="verde" />);
    const botao = screen.getByRole("button");
    expect(fireEvent.keyDown(botao, { key: " ", repeat: true })).toBe(false);
    rerender(<BotaoRodada variacao={variacao} estado="apertou" />);
    expect(fireEvent.keyDown(botao, { key: " " })).toBe(false);
  });

  test("menu de contexto fica bloqueado", () => {
    render(<BotaoRodada variacao={variacao} estado="verde" />);
    const botao = screen.getByRole("button");
    const evento = createEvent.contextMenu(botao);
    fireEvent(botao, evento);
    expect(evento.defaultPrevented).toBe(true);
  });

  test("a região viva fica fora do botão e acompanha só o texto do estado", () => {
    const { container, rerender } = render(<BotaoRodada variacao={variacao} estado="amarelo" />);
    const regiao = container.querySelector('[aria-live="assertive"]');
    expect(regiao?.closest("button")).toBeNull();
    expect(regiao?.textContent).toBe("ESPERA");
    rerender(<BotaoRodada variacao={variacao} estado="verde" />);
    expect(container.querySelector('[aria-live="assertive"]')).toBe(regiao);
    expect(regiao?.textContent).toBe("JÁ!");
  });

  test("rotulo troca o texto no botão e na região viva", () => {
    const { container } = render(
      <BotaoRodada variacao={variacao} estado="espera" rotulo="PRONTO?" />,
    );
    expect(screen.getByRole("button", { name: "PRONTO?" })).toBeDefined();
    expect(container.querySelector("[aria-live]")?.textContent).toBe("PRONTO?");
    expect(container.textContent).not.toContain("AGUARDE");
  });
});

test("do amarelo ao verde é uma vez só; a rodada seguinte abre outra", () => {
  const aoApertar = vi.fn();
  const { rerender } = render(<BotaoRodada estado="amarelo" onApertar={aoApertar} />);
  const botao = screen.getByRole("button");
  const ir = (estado: EstadoBotao) =>
    rerender(<BotaoRodada estado={estado} onApertar={aoApertar} />);
  fireEvent.pointerDown(botao, PONTEIRO);
  // O verde entrou antes de a tela saber que queimou.
  ir("verde");
  fireEvent.pointerDown(botao, PONTEIRO);
  expect(aoApertar).toHaveBeenCalledTimes(1);
  ir("queimou");
  ir("amarelo");
  ir("verde");
  fireEvent.pointerDown(botao, PONTEIRO);
  expect(aoApertar).toHaveBeenCalledTimes(2);
  // Rodada nova sem estado nenhum no meio.
  ir("amarelo");
  fireEvent.pointerDown(botao, PONTEIRO);
  expect(aoApertar).toHaveBeenCalledTimes(3);
});

test("sem variação, vale a A", () => {
  render(<BotaoRodada estado="espera" />);
  expect(screen.getByRole("button").getAttribute("data-variacao")).toBe("A");
});

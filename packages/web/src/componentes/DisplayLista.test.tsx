import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { DisplayLista, type ItemLista } from "./DisplayLista";

const ANA: ItemLista = {
  id: "ana",
  nome: "Ana",
  avatar: { estilo: "fun-emoji", semente: "Ana" },
  sinal: "apertou",
};
const PEDRO: ItemLista = { id: "pedro", nome: "Pedro", sinal: "aguardando" };
const VAZIO = "Ninguém escalado ainda";

test.each(["linhas", "compacto"] as const)("lista é só leitura em %s", (modo) => {
  render(<DisplayLista rotulo="Escalados" itens={[ANA, PEDRO]} modo={modo} vazio={VAZIO} />);
  const lista = screen.getByRole("list", { name: "Escalados" });
  expect(within(lista).getAllByRole("listitem")).toHaveLength(2);
  expect(within(lista).queryByRole("button")).toBeNull();
  expect(within(lista).queryByRole("link")).toBeNull();
  expect(lista.querySelector("[tabindex]")).toBeNull();
});

test("colunas seguem o que os itens trazem", () => {
  const { container, rerender } = render(
    <DisplayLista rotulo="Escalados" itens={[ANA, PEDRO]} vazio={VAZIO} />,
  );
  expect(container.querySelector(".lista-posicao")).toBeNull();
  expect(container.querySelector(".lista-valor")).toBeNull();
  rerender(
    <DisplayLista
      rotulo="Escalados"
      itens={[{ ...ANA, posicao: "1º", valor: "7" }, PEDRO]}
      vazio={VAZIO}
    />,
  );
  expect(container.querySelectorAll(".lista-posicao")).toHaveLength(1);
  expect(container.querySelectorAll(".lista-valor")).toHaveLength(1);
});

test("compacto esconde o nome na tela, não no leitor", () => {
  render(<DisplayLista rotulo="Rivais" itens={[ANA]} modo="compacto" vazio={VAZIO} />);
  const item = screen.getByRole("listitem");
  expect(item.textContent).toContain("Ana");
  expect(item.textContent).toContain("Já apertou");
  expect(screen.getByText(/Ana/).className).toBe("sr-only");
  for (const el of item.querySelectorAll<HTMLElement>("*")) {
    expect(getComputedStyle(el).display).not.toBe("none");
  }
});

test("vazia mostra a frase, sem lista vazia", () => {
  render(<DisplayLista rotulo="Escalados" itens={[]} vazio={VAZIO} />);
  expect(screen.getByText(VAZIO)).toBeDefined();
  expect(screen.queryByRole("list")).toBeNull();
});

test("carregando avisa e não mostra vazio", () => {
  const { container } = render(
    <DisplayLista rotulo="Escalados" itens={[]} vazio={VAZIO} carregando />,
  );
  expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
  const aviso = screen.getByRole("status");
  expect(aviso.textContent).toBe("Carregando…");
  // Dentro de aria-busy, o leitor poderia segurar o anúncio até o fim.
  expect(aviso.closest('[aria-busy="true"]')).toBeNull();
  expect(screen.queryByText(VAZIO)).toBeNull();
});

test("item lê o valor com vírgula", () => {
  render(<DisplayLista rotulo="Resultado" itens={[{ ...ANA, valor: "0,312" }]} vazio={VAZIO} />);
  const item = screen.getByRole("listitem");
  expect(within(item).getByText("0,312").closest('[aria-hidden="true"]')).toBeNull();
  expect(within(item).getByText("0.312").closest('[aria-hidden="true"]')).not.toBeNull();
});

test("nome inteiro fica no title, e o detalhe aparece", () => {
  const nome = "W".repeat(20);
  render(
    <DisplayLista
      rotulo="Jogadores"
      itens={[{ id: "w", nome, sinal: "offline", detalhe: "visto por último às 21:40" }]}
      vazio={VAZIO}
    />,
  );
  expect(screen.getByText(nome).title).toBe(nome);
  expect(screen.getByText("visto por último às 21:40")).toBeDefined();
});

test("a região do aviso já existe antes de carregar, para o leitor anunciar", () => {
  const { rerender } = render(<DisplayLista rotulo="Escalados" itens={[ANA]} vazio={VAZIO} />);
  const regiao = screen.getByRole("status");
  expect(regiao.textContent).toBe("");
  rerender(<DisplayLista rotulo="Escalados" itens={[ANA]} vazio={VAZIO} carregando />);
  expect(screen.getByRole("status")).toBe(regiao);
  expect(regiao.textContent).toBe("Carregando…");
});

test("o rótulo é lido uma vez: como nome da lista ou, sem lista, como texto", () => {
  const { rerender } = render(<DisplayLista rotulo="Escalados" itens={[ANA]} vazio={VAZIO} />);
  expect(screen.getByRole("list", { name: "Escalados" })).toBeDefined();
  expect(screen.getByText("Escalados").closest('[aria-hidden="true"]')).not.toBeNull();
  rerender(<DisplayLista rotulo="Escalados" itens={[]} vazio={VAZIO} />);
  expect(screen.getByText("Escalados").closest('[aria-hidden="true"]')).toBeNull();
});

test("compacto: o title com o nome fica fora do leitor de tela", () => {
  render(<DisplayLista rotulo="Rivais" itens={[ANA]} modo="compacto" vazio={VAZIO} />);
  expect(screen.getByRole("listitem").hasAttribute("title")).toBe(false);
  expect(screen.getByTitle("Ana").getAttribute("aria-hidden")).toBe("true");
});

test("fora do telão, as mesmas classes e variáveis de antes", () => {
  render(<DisplayLista rotulo="Escalados" itens={[ANA, PEDRO]} vazio={VAZIO} />);
  const lista = screen.getByRole("list", { name: "Escalados" });
  expect(lista.className).toBe("lista lista-linhas lista-poucos");
  expect(lista.hasAttribute("data-colunas")).toBe(false);
  // só as linhas por coluna; nenhuma variável de tamanho do telão
  expect(lista.getAttribute("style")).not.toMatch(/--(lista-nome|lista-avatar|sinal|mensagem)/);
});

test("16 itens mostram os 16 nomes", () => {
  const itens = Array.from({ length: 16 }, (_, i) => ({ id: `j${i}`, nome: `Jogador ${i + 1}` }));
  render(<DisplayLista rotulo="Jogadores" itens={itens} vazio={VAZIO} />);
  for (const item of itens) expect(screen.getByText(item.nome).className).toBe("lista-nome");
});

test("colunas 2 põe data-colunas", () => {
  const { rerender } = render(
    <DisplayLista rotulo="Jogadores" itens={[ANA, PEDRO]} colunas={2} vazio={VAZIO} />,
  );
  expect(screen.getByRole("list", { name: "Jogadores" }).getAttribute("data-colunas")).toBe("2");
  rerender(<DisplayLista rotulo="Jogadores" itens={[ANA, PEDRO]} colunas={3} vazio={VAZIO} />);
  expect(screen.getByRole("list", { name: "Jogadores" }).getAttribute("data-colunas")).toBe("3");
});

test("modo compacto continua como hoje", () => {
  render(<DisplayLista rotulo="Rivais" itens={[ANA]} modo="compacto" colunas={2} vazio={VAZIO} />);
  const lista = screen.getByRole("list", { name: "Rivais" });
  expect(lista.className).toBe("lista lista-compacta");
  expect(lista.hasAttribute("data-colunas")).toBe(false);
});

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { Bloco } from "./Bloco";
import { Confirmacao } from "./Confirmacao";
import * as foco from "./foco";

const JOGO = { rotulo: "Nome ou código do jogo", aceitos: ["Natal 2026", "K7M4Q"] };

function Exemplo({
  digitar,
  onConfirmar = () => {},
  onFechar,
}: {
  digitar?: typeof JOGO;
  onConfirmar?: (digitado: string) => void;
  onFechar?: () => void;
}) {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <button type="button">OUTRA</button>
      <button type="button" onClick={() => setAberta(true)}>
        ABRIR
      </button>
      <Confirmacao
        aberta={aberta}
        onFechar={() => {
          onFechar?.();
          setAberta(false);
        }}
        titulo="Apagar o Natal 2026?"
        consequencia="Isso apaga as 40 rodadas para sempre."
        textoConfirmar="APAGAR"
        onConfirmar={onConfirmar}
        {...(digitar && { digitar })}
      />
    </>
  );
}
const tecla = (name: string) => screen.getByRole("button", { name });
const campo = () => screen.getByLabelText<HTMLInputElement>(JOGO.rotulo);
const abrir = () => userEvent.click(tecla("ABRIR"));

test("pergunta e consequência dão nome e descrição à janela, com o foco em CANCELAR", async () => {
  render(<Exemplo />);
  expect(screen.queryByRole("alertdialog")).toBeNull();
  await abrir();
  const janela = screen.getByRole("alertdialog", { name: "Apagar o Natal 2026?" });
  const descricao = document.getElementById(janela.getAttribute("aria-describedby") ?? "");
  expect(descricao?.textContent).toBe("Isso apaga as 40 rodadas para sempre.");
  expect(document.activeElement).toBe(tecla("CANCELAR"));
});

test("confirmar roda a ação e depois fecha, uma vez cada", async () => {
  const ordem: string[] = [];
  render(
    <Exemplo onConfirmar={() => ordem.push("confirmar")} onFechar={() => ordem.push("fechar")} />,
  );
  await abrir();
  await userEvent.click(tecla("APAGAR"));
  expect(ordem).toEqual(["confirmar", "fechar"]);
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("CEN-55 · confirmar só destrava com o nome ou o código", async () => {
  const aoConfirmar = vi.fn();
  render(<Exemplo digitar={JOGO} onConfirmar={aoConfirmar} />);
  await abrir();
  const travada = () => tecla("APAGAR").getAttribute("aria-disabled") === "true";
  for (const errado of ["   ", "Natal", "Natal 2025", "K7M4"]) {
    await userEvent.clear(campo());
    await userEvent.type(campo(), `${errado}{Enter}`);
    expect(travada(), errado).toBe(true);
    await userEvent.click(tecla("APAGAR"));
  }
  expect(aoConfirmar).not.toHaveBeenCalled();
  for (const certo of ["natal 2026", "Natal 2026", " k7m4q "]) {
    await userEvent.clear(campo());
    await userEvent.type(campo(), certo);
    expect(travada(), certo).toBe(false);
  }
  await userEvent.type(campo(), "{Enter}");
  expect(aoConfirmar).toHaveBeenCalledOnce();
});

test("travada, o formulário não confirma nem enviado por fora da tecla", async () => {
  const aoConfirmar = vi.fn();
  render(<Exemplo digitar={JOGO} onConfirmar={aoConfirmar} />);
  await abrir();
  await userEvent.type(campo(), "Natal");
  campo().form?.requestSubmit();
  expect(aoConfirmar).not.toHaveBeenCalled();
  expect(screen.getByRole("alertdialog")).toBeDefined();
});

test("Esc cancela sem confirmar", async () => {
  const aoConfirmar = vi.fn();
  const aoFechar = vi.fn();
  render(<Exemplo onConfirmar={aoConfirmar} onFechar={aoFechar} />);
  await abrir();
  await userEvent.keyboard("{Escape}");
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(aoFechar).toHaveBeenCalledOnce();
  expect(aoConfirmar).not.toHaveBeenCalled();
});

test("reabrir começa com o campo vazio", async () => {
  render(<Exemplo digitar={JOGO} />);
  await abrir();
  await userEvent.type(campo(), "K7M4Q");
  await userEvent.click(tecla("CANCELAR"));
  await abrir();
  expect(campo().value).toBe("");
  expect(tecla("APAGAR").getAttribute("aria-disabled")).toBe("true");
});

test("o foco volta a quem abriu", async () => {
  render(<Exemplo />);
  await abrir();
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(document.activeElement).toBe(tecla("ABRIR")));
});

test("ao fechar, devolve o foco pelo focar", async () => {
  const focar = vi.spyOn(foco, "focar");
  render(<Exemplo />);
  await abrir();
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(focar).toHaveBeenCalledWith(tecla("ABRIR")));
  expect(document.activeElement).toBe(tecla("ABRIR"));
  focar.mockRestore();
});

function Lista({ nomes: iniciais, semLista }: { nomes: string[]; semLista?: "some" }) {
  const [nomes, setNomes] = useState(iniciais);
  const [alvo, setAlvo] = useState<string>();
  return (
    <>
      <button type="button">TOPO</button>
      <Bloco titulo="Jogadores" topo={<button type="button">AJUDA</button>}>
        {(nomes.length > 0 || !semLista) && (
          <ul>
            {nomes.map((nome) => (
              <li key={nome}>
                <button type="button" onClick={() => setAlvo(nome)}>
                  {nome}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Bloco>
      <Confirmacao
        aberta={alvo !== undefined}
        onFechar={() => setAlvo(undefined)}
        titulo="Remover?"
        consequencia="Sai do jogo."
        textoConfirmar="REMOVER"
        onConfirmar={() => setNomes(nomes.filter((nome) => nome !== alvo))}
      />
    </>
  );
}

test("se a linha de quem abriu sumiu, o foco fica na mesma lista", async () => {
  render(<Lista nomes={["Ana", "Zeca"]} />);
  await userEvent.click(tecla("Zeca"));
  await userEvent.click(tecla("REMOVER"));
  await waitFor(() => expect(document.activeElement).toBe(tecla("Ana")));
});

test.each([
  ["ficou vazia", {}],
  ["sumiu", { semLista: "some" }],
] as const)("se a lista %s, o foco vai para o título do bloco", async (_, resto) => {
  render(<Lista nomes={["Zeca"]} {...resto} />);
  const titulo = screen.getByRole("heading", { name: "Jogadores" });
  expect(titulo.hasAttribute("tabindex")).toBe(false);
  await userEvent.click(tecla("Zeca"));
  await userEvent.click(tecla("REMOVER"));
  await waitFor(() => expect(document.activeElement).toBe(titulo));
  expect(titulo.getAttribute("tabindex")).toBe("-1");
});

/** Uma janela que manda o foco a outro lugar depois de confirmar. */
function ComDestino() {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <div data-testid="destino" tabIndex={-1} />
      <button type="button" onClick={() => setAberta(true)}>
        ABRIR
      </button>
      <Confirmacao
        aberta={aberta}
        onFechar={() => setAberta(false)}
        titulo="Tirar a Ana?"
        consequencia="Ela sai da sala."
        textoConfirmar="TIRAR"
        onConfirmar={() => {}}
        focoAoConfirmar={() => screen.getByTestId("destino")}
      />
    </>
  );
}

test("com focoAoConfirmar, confirmar leva o foco para lá e cancelar volta a quem abriu", async () => {
  render(<ComDestino />);
  await abrir();
  await userEvent.click(tecla("CANCELAR"));
  await waitFor(() => expect(document.activeElement).toBe(tecla("ABRIR")));
  await abrir();
  await userEvent.click(tecla("TIRAR"));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId("destino")));
});

test("onConfirmar recebe o texto como foi digitado", async () => {
  const aoConfirmar = vi.fn();
  render(<Exemplo digitar={JOGO} onConfirmar={aoConfirmar} />);
  await abrir();
  await userEvent.type(campo(), "  natal 2026 ");
  await userEvent.click(tecla("APAGAR"));
  expect(aoConfirmar).toHaveBeenCalledExactlyOnceWith("  natal 2026 ");
});

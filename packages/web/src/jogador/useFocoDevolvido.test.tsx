import { act, render } from "@testing-library/react";
import { useRef } from "react";
import { expect, test, vi } from "vitest";
import { Bloco } from "../componentes/Bloco.tsx";
import * as foco from "../componentes/foco.ts";
import { useFocoDevolvido } from "./useFocoDevolvido.ts";

function Tela({ linhas, comLista }: { linhas: string[]; comLista: boolean }) {
  const lista = useRef<HTMLDivElement>(null);
  const titulo = useRef<HTMLDivElement>(null);
  useFocoDevolvido({ lista, titulo, chave: linhas.join(",") + String(comLista) });
  return (
    <main>
      <div ref={titulo}>
        <Bloco titulo="SALA">
          <p>módulo</p>
        </Bloco>
      </div>
      {comLista && (
        <div className="lista" tabIndex={-1} ref={lista}>
          <ul>
            {linhas.map((l) => (
              <li key={l}>
                <button type="button">{l}</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <button type="button">fora</button>
    </main>
  );
}

const botao = (nome: string) => {
  const b = [...document.querySelectorAll("button")].find((e) => e.textContent === nome);
  if (b === undefined) throw new Error(`sem ${nome}`);
  return b;
};

test("linha que some com o foco leva o foco à lista; sem lista, ao título", () => {
  const r = render(<Tela linhas={["Ana", "Pedro"]} comLista />);
  act(() => botao("Pedro").focus());
  r.rerender(<Tela linhas={["Ana"]} comLista />);
  const grupo = document.querySelector<HTMLElement>(".lista");
  expect(document.activeElement).toBe(grupo);

  // a lista inteira some com o foco nela: vai para o título do bloco do momento
  r.rerender(<Tela linhas={["Ana"]} comLista={false} />);
  const titulo = document.querySelector<HTMLElement>(".bloco-titulo");
  expect(document.activeElement).toBe(titulo);
  expect(titulo?.tabIndex).toBe(-1);

  // o foco num elemento que continua na tela não é mexido
  r.rerender(<Tela linhas={["Ana", "Maria"]} comLista />);
  act(() => botao("fora").focus());
  r.rerender(<Tela linhas={["Maria"]} comLista />);
  expect(document.activeElement).toBe(botao("fora"));
});

test("o foco devolvido usa focar e não rola", () => {
  const focar = vi.spyOn(foco, "focar");
  const nativo = vi.spyOn(HTMLElement.prototype, "focus");
  const r = render(<Tela linhas={["Ana", "Pedro"]} comLista />);
  act(() => botao("Pedro").focus());
  nativo.mockClear();
  r.rerender(<Tela linhas={["Ana"]} comLista />);
  const grupo = document.querySelector<HTMLElement>(".lista");
  expect(focar).toHaveBeenCalledWith(grupo);
  expect(nativo).toHaveBeenCalledWith({ preventScroll: true, focusVisible: false });
  r.rerender(<Tela linhas={["Ana"]} comLista={false} />);
  expect(focar).toHaveBeenLastCalledWith(document.querySelector(".bloco-titulo"));
  focar.mockRestore();
  nativo.mockRestore();
});

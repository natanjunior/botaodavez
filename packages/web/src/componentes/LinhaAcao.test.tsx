import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import type { ItemLista } from "./DisplayLista";
import { LinhaAcao, ListaAcoes } from "./LinhaAcao";
import { Tecla } from "./Tecla";

const ANA: ItemLista = { id: "ana", nome: "Ana", sinal: "online" };

test("linha traz o item lido e as teclas fora do display", () => {
  render(
    <ListaAcoes rotulo="Pedidos">
      <LinhaAcao
        item={ANA}
        acoes={
          <>
            <Tecla>ACEITAR</Tecla>
            <Tecla>RECUSAR</Tecla>
          </>
        }
      />
    </ListaAcoes>,
  );
  // Uma só lista na página: a linha não traz outra dentro.
  const lista = screen.getByRole("list", { name: "Pedidos" });
  const linha = within(lista).getByRole("listitem");
  expect(within(linha).getByText("Ana")).toBeDefined();
  expect(within(linha).getByText("Online")).toBeDefined();
  const teclas = within(linha).getAllByRole("button");
  expect(teclas).toHaveLength(2);
  for (const tecla of teclas) expect(tecla.closest(".display-item, .display-vidro")).toBeNull();
});

test("linha de uma informação lê o número e o rótulo", () => {
  const { rerender } = render(
    <LinhaAcao
      item={{ numero: "7", casas: 2, rotulo: "Pontos da Ana" }}
      acoes={<Tecla>MAIS</Tecla>}
    />,
  );
  const lido = () => {
    const copia = screen.getByRole("listitem").cloneNode(true) as HTMLElement;
    for (const oculto of copia.querySelectorAll("[aria-hidden='true']")) oculto.remove();
    return copia.textContent;
  };
  expect(lido()).toBe("7 Pontos da AnaMAIS");
  expect(screen.getByRole("button").closest(".display-vidro")).toBeNull();
  rerender(<LinhaAcao item={{ numero: "", casas: 2, rotulo: "Pontos" }} acoes={null} />);
  expect(lido()).toBe("vazio Pontos");
});

test("as colunas são impressas uma vez e ficam fora do leitor de tela", () => {
  render(
    <ListaAcoes rotulo="Jogadores" colunas={["JOGADOR", "ESCALAÇÃO"]}>
      <LinhaAcao item={ANA} acoes={<Tecla>ESCALAR</Tecla>} />
      <LinhaAcao item={{ ...ANA, id: "bia", nome: "Bia" }} acoes={<Tecla>ESCALAR</Tecla>} />
    </ListaAcoes>,
  );
  for (const coluna of ["JOGADOR", "ESCALAÇÃO"]) {
    expect(screen.getByText(coluna).closest("[aria-hidden='true']")).not.toBeNull();
    expect(screen.getByText(coluna).closest("ul")).toBeNull();
  }
});

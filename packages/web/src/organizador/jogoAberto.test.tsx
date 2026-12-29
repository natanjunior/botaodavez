import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import {
  type JogoAberto,
  JogoAbertoProvider,
  useAnunciarJogoAberto,
  useJogoAberto,
} from "./jogoAberto.tsx";

function Anuncia({ jogo }: { jogo: JogoAberto | null }) {
  useAnunciarJogoAberto(jogo);
  return null;
}

function Le() {
  const jogo = useJogoAberto();
  return <p>{jogo === null ? "nenhum" : `${jogo.codigo} ${jogo.nome} ${jogo.encerrado}`}</p>;
}

test("o anúncio chega a quem lê e some ao desmontar", () => {
  const jogo = { codigo: "K7M4Q", nome: "Ceia", encerrado: false };
  const { rerender } = render(
    <JogoAbertoProvider>
      <Anuncia jogo={jogo} />
      <Le />
    </JogoAbertoProvider>,
  );
  expect(screen.getByText("K7M4Q Ceia false")).toBeDefined();
  rerender(
    <JogoAbertoProvider>
      <Anuncia jogo={{ ...jogo, nome: "Ceia 2" }} />
      <Le />
    </JogoAbertoProvider>,
  );
  expect(screen.getByText("K7M4Q Ceia 2 false")).toBeDefined();
  rerender(
    <JogoAbertoProvider>
      <Le />
    </JogoAbertoProvider>,
  );
  expect(screen.getByText("nenhum")).toBeDefined();
});

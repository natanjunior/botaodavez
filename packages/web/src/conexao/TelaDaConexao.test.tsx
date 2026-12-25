import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { marcarVersaoNova } from "../aparelho/versao.ts";
import { TelaAtualizeOApp, TelaSemConexao } from "./TelaDaConexao.tsx";

const CELULAR =
  "Confere o Wi-Fi ou os dados do celular. O jogo volta sozinho quando a internet voltar.";

/** O título e o apoio desenhados do `DisplayMensagem` (a região viva repete o mesmo texto). */
function titulos(): string[] {
  return [...document.querySelectorAll(".mensagem-titulo")].map((e) => e.textContent ?? "");
}
function apoios(): string[] {
  return [...document.querySelectorAll(".mensagem-apoio")].map((e) => e.textContent ?? "");
}

test("SEM CONEXÃO com o texto, o código e TENTAR AGORA preta", async () => {
  const tentarAgora = vi.fn();
  render(
    <TelaSemConexao
      texto={CELULAR}
      motivo="rede"
      codigo="K7M4Q"
      tentarAgora={tentarAgora}
      tentando={false}
      limiteAte={null}
    />,
  );
  expect(titulos()).toEqual(["SEM CONEXÃO"]);
  expect(apoios()).toEqual([CELULAR]);
  expect(screen.getByRole("img", { name: "Código do jogo: K 7 M 4 Q" })).toBeDefined();
  const tecla = screen.getByRole("button", { name: "TENTAR AGORA" });
  expect(tecla.className).toContain("tecla-preta");
  expect(tecla.getAttribute("aria-disabled")).toBeNull();
  await userEvent.click(tecla);
  expect(tentarAgora).toHaveBeenCalledTimes(1);
});

test("ATUALIZE O APP sem versão esperando mostra só o texto", () => {
  render(<TelaAtualizeOApp codigo="K7M4Q" />);
  expect(titulos()).toEqual(["ATUALIZE O APP"]);
  expect(apoios()).toEqual(["Atualize o app para continuar jogando."]);
  expect(screen.getByRole("img", { name: "Código do jogo: K 7 M 4 Q" })).toBeDefined();
  expect(screen.queryByRole("button")).toBeNull();
});

test("ATUALIZE O APP com versão esperando mostra ATUALIZAR", () => {
  marcarVersaoNova();
  render(<TelaAtualizeOApp />);
  expect(titulos()).toEqual(["ATUALIZE O APP"]);
  expect(screen.getByRole("button", { name: "ATUALIZAR" })).toBeDefined();
});

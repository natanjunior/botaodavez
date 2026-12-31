import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { CREDITOS } from "../componentes/avatar/estilos.ts";
import { Sobre } from "./Sobre.tsx";

test("título, quem criou e o crédito com os links; FECHAR fecha", async () => {
  const onFechar = vi.fn();
  render(<Sobre aberto onFechar={onFechar} voltarA={{ current: null }} />);
  const janela = screen.getByRole("dialog", { name: "SOBRE O BOTÃO DA VEZ" });
  const paragrafos = [...janela.querySelectorAll("p")].map((p) => p.textContent);
  expect(paragrafos).toEqual([
    "Criado por Natan.",
    "Avatares adaptados de Fun Emoji Set, de Davis Uche, licença CC BY 4.0.",
  ]);
  const { urlObra, urlLicenca } = CREDITOS["fun-emoji"];
  expect(screen.getByRole("link", { name: "Fun Emoji Set" }).getAttribute("href")).toBe(urlObra);
  expect(screen.getByRole("link", { name: "CC BY 4.0" }).getAttribute("href")).toBe(urlLicenca);
  await userEvent.setup().click(screen.getByRole("button", { name: "FECHAR" }));
  expect(onFechar).toHaveBeenCalledTimes(1);
});

test("fechado, não desenha nada", () => {
  render(<Sobre aberto={false} onFechar={vi.fn()} voltarA={{ current: null }} />);
  expect(screen.queryByRole("dialog")).toBeNull();
});

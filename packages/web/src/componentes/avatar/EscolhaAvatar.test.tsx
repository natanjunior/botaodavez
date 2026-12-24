import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { EscolhaAvatar } from "./EscolhaAvatar";

const SEMENTES = ["Ana", "Pedro", "Bia"];
const montar = (semente: string, aoMudar = vi.fn(), estilo = "fun-emoji") =>
  render(
    <EscolhaAvatar
      valor={{ estilo, semente }}
      sementes={SEMENTES}
      onMudar={aoMudar}
      sortear={() => "nova"}
    />,
  );

test("cada avatar da grade tem nome", async () => {
  const aoMudar = vi.fn();
  montar("Pedro", aoMudar);
  expect(screen.getAllByRole("radio")).toHaveLength(3);
  expect(screen.getByRole("radio", { name: "Avatar 2" }).getAttribute("aria-checked")).toBe("true");
  await userEvent.click(screen.getByRole("radio", { name: "Avatar 3" }));
  expect(aoMudar).toHaveBeenCalledExactlyOnceWith({ estilo: "fun-emoji", semente: "Bia" });
});

test("semente fora da grade: nenhum marcado, e o escolhido continua grande", async () => {
  const { container } = montar("nova");
  expect(screen.queryAllByRole("radio", { checked: true })).toEqual([]);
  await waitFor(() => expect(container.querySelector(".avatar-escolhido img")).not.toBeNull());
});

test("escolha de avatar mostra o crédito", () => {
  const { container } = montar("Ana");
  expect(container.textContent).toContain(
    "Adaptado de Fun Emoji Set, de Davis Uche, licença CC BY 4.0.",
  );
  expect(screen.getByRole("link", { name: "CC BY 4.0" }).getAttribute("href")).toBe(
    "https://creativecommons.org/licenses/by/4.0/",
  );
});

test("sortear escolhe a semente nova, no estilo que existe", async () => {
  const aoMudar = vi.fn();
  montar("Ana", aoMudar, "bottts");
  await userEvent.click(screen.getByRole("button", { name: "SORTEAR OUTRO" }));
  expect(aoMudar).toHaveBeenCalledExactlyOnceWith({ estilo: "fun-emoji", semente: "nova" });
});

test("sortear avisa o leitor de tela, também na segunda vez", async () => {
  montar("Ana");
  const aviso = screen.getByRole("status");
  expect(aviso.textContent).toBe("");
  const sortear = screen.getByRole("button", { name: "SORTEAR OUTRO" });
  await userEvent.click(sortear);
  const primeiro = aviso.textContent;
  expect(primeiro?.trim()).toBe("Novo avatar sorteado");
  // Texto igual não é anunciado de novo: alguma coisa nele tem de mudar.
  await userEvent.click(sortear);
  expect(aviso.textContent?.trim()).toBe("Novo avatar sorteado");
  expect(aviso.textContent).not.toBe(primeiro);
});

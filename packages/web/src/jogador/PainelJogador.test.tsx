import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { DadosAvatar } from "../componentes/avatar/estilos.ts";
import { type MomentoPainel, PainelJogador } from "./PainelJogador.tsx";
import { SEM_CONEXAO_SERVIDOR, TROCAR_DEPOIS } from "./textos.ts";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1";
const AVATAR: DadosAvatar = { estilo: "fun-emoji", semente: "Ana" };

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
});

type Opcoes = {
  aberto?: boolean;
  momento?: MomentoPainel;
  semServidor?: boolean;
  mudo?: boolean;
  rodadaEmAndamento?: boolean;
};

function montar(inicial: Opcoes = {}) {
  const aoFechar = vi.fn();
  const setMudo = vi.fn();
  const enviar = vi.fn(() => true);
  const aoTrocarNome = vi.fn();
  const refAvatar = createRef<HTMLButtonElement>();
  function painel(o: Opcoes) {
    return (
      <>
        <button ref={refAvatar} type="button">
          avatar
        </button>
        <PainelJogador
          aberto={o.aberto ?? true}
          aoFechar={aoFechar}
          eu={{ nome: "Ana", avatar: AVATAR }}
          momento={o.momento ?? "livre"}
          rodadaEmAndamento={o.rodadaEmAndamento ?? o.momento === "minhaRodada"}
          semServidor={o.semServidor ?? false}
          mudo={o.mudo ?? false}
          setMudo={setMudo}
          jogo={{ enviar }}
          aoTrocarNome={aoTrocarNome}
          refAvatar={refAvatar}
        />
      </>
    );
  }
  const r = render(painel(inicial));
  return {
    aoFechar,
    setMudo,
    enviar,
    aoTrocarNome,
    refAvatar,
    usuario: userEvent.setup(),
    mudar: (o: Opcoes) => r.rerender(painel({ ...inicial, ...o })),
  };
}

const tecla = (nome: string) => screen.getByRole("button", { name: nome });
const titulo = () => screen.getByRole("heading", { name: "Ana" });
/** A tecla trava com o motivo logo abaixo, ligado a ela pelo `aria-describedby`. */
function travadaCom(botao: HTMLElement, motivo: string) {
  expect(botao.getAttribute("aria-disabled")).toBe("true");
  const ids = botao.getAttribute("aria-describedby")?.split(" ") ?? [];
  const textos = ids.map((id) => document.getElementById(id)?.textContent);
  expect(textos).toContain(motivo);
}

test("abrir foca o título e fechar devolve ao avatar", async () => {
  const p = montar({ aberto: false });
  p.mudar({ aberto: true });
  expect(document.activeElement).toBe(titulo());
  p.mudar({ aberto: false });
  // o Radix devolve o foco num `setTimeout` depois de desmontar
  await waitFor(() => expect(document.activeElement).toBe(p.refAvatar.current));
});

test("Esc, ✕ e o véu fecham", async () => {
  const p = montar();
  await p.usuario.keyboard("{Escape}");
  expect(p.aoFechar).toHaveBeenCalledTimes(1);
  await p.usuario.click(tecla("Fechar menu"));
  expect(p.aoFechar).toHaveBeenCalledTimes(2);
  const veu = document.querySelector<HTMLElement>("[data-slot='sheet-overlay']");
  expect(veu).not.toBeNull();
  await p.usuario.click(veu as HTMLElement);
  expect(p.aoFechar).toHaveBeenCalledTimes(3);
});

test("o par do Som liga o mudo", async () => {
  const p = montar({ mudo: false });
  expect(screen.getByRole("status").textContent).toBe("SOM LIGADO");
  await p.usuario.click(tecla("DESLIGAR SOM"));
  expect(p.setMudo).toHaveBeenCalledWith(true);
  p.mudar({ mudo: true });
  expect(screen.getByRole("status").textContent).toBe("SOM DESLIGADO");
  await p.usuario.click(tecla("LIGAR SOM"));
  expect(p.setMudo).toHaveBeenLastCalledWith(false);
});

test("INSTALAR some no escalado e na minha rodada", () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(IPHONE);
  const p = montar({ momento: "livre" });
  expect(screen.queryByRole("button", { name: "INSTALAR O APP" })).not.toBeNull();
  p.mudar({ momento: "escalado" });
  expect(screen.queryByRole("button", { name: "INSTALAR O APP" })).toBeNull();
  p.mudar({ momento: "minhaRodada" });
  expect(screen.queryByRole("button", { name: "INSTALAR O APP" })).toBeNull();
});

test("na minha rodada, TROCAR NOME travada com o motivo, sem SAIR; Som livre", async () => {
  const p = montar({ momento: "minhaRodada" });
  travadaCom(tecla("TROCAR NOME E AVATAR"), TROCAR_DEPOIS);
  expect(screen.queryByRole("button", { name: "SAIR DO JOGO" })).toBeNull();
  await p.usuario.click(tecla("TROCAR NOME E AVATAR"));
  expect(p.aoTrocarNome).not.toHaveBeenCalled();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  const chave = tecla("DESLIGAR SOM");
  expect(chave.getAttribute("aria-disabled")).toBeNull();
  await p.usuario.click(chave);
  expect(p.setMudo).toHaveBeenCalledWith(true);
});

test("com rodada em andamento sem mim, TROCAR NOME E AVATAR travada e SAIR livre", () => {
  montar({ rodadaEmAndamento: true });
  travadaCom(tecla("TROCAR NOME E AVATAR"), TROCAR_DEPOIS);
  expect(tecla("SAIR DO JOGO").getAttribute("aria-disabled")).toBeNull();
});

test("sem servidor, SAIR travada com Sem conexão com o servidor", async () => {
  const p = montar({ semServidor: true });
  travadaCom(tecla("SAIR DO JOGO"), SEM_CONEXAO_SERVIDOR);
  await p.usuario.click(tecla("SAIR DO JOGO"));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  // no escalado também
  p.mudar({ momento: "escalado" });
  travadaCom(tecla("SAIR DO JOGO"), SEM_CONEXAO_SERVIDOR);
});

test("TROCAR NOME E AVATAR navega para a tela de trocar", async () => {
  const p = montar();
  await p.usuario.click(tecla("TROCAR NOME E AVATAR"));
  expect(p.aoTrocarNome).toHaveBeenCalledTimes(1);
  // o painel não edita nada
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(p.enviar).not.toHaveBeenCalled();
});

test("a Confirmacao do SAIR fecha quando o painel fecha sozinho", async () => {
  const p = montar();
  await p.usuario.click(tecla("SAIR DO JOGO"));
  expect(screen.getByRole("alertdialog")).not.toBeNull();
  act(() => p.mudar({ aberto: false }));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  // reabrir não traz a janela de volta
  p.mudar({ aberto: true });
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("SAIR confirmado manda sair", async () => {
  const p = montar();
  await p.usuario.click(tecla("SAIR DO JOGO"));
  await p.usuario.click(tecla("SAIR"));
  expect(p.enviar).toHaveBeenCalledWith({ tipo: "sair" });
});

test("mostra o avatar e o nome", () => {
  montar();
  expect(titulo()).not.toBeNull();
});

test("ordem: SOM, TROCAR NOME E AVATAR, INSTALAR, SOBRE, SAIR DO JOGO", () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(IPHONE);
  montar();
  const teclas = within(screen.getByRole("dialog"))
    .getAllByRole("button")
    .map((b) => b.getAttribute("aria-label") ?? b.textContent);
  expect(teclas).toEqual([
    "Fechar menu",
    expect.stringContaining("DESLIGAR SOM"),
    "TROCAR NOME E AVATAR",
    "INSTALAR O APP",
    "SOBRE",
    "SAIR DO JOGO",
  ]);
  expect(screen.getByText("SOM").compareDocumentPosition(tecla("DESLIGAR SOM"))).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
});

test("SOM é o par ação + estado", () => {
  montar();
  const par = tecla("DESLIGAR SOM").closest(".acao-estado");
  expect(par?.querySelector(".acao-etiqueta")?.textContent).toContain("SOM LIGADO");
  expect(screen.queryByRole("switch")).toBeNull();
});

test("não mostra o código do jogo nem a frase do iPhone", () => {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(IPHONE);
  montar();
  expect(screen.queryByText(/^Jogo /)).toBeNull();
  expect(screen.queryByText(/modo silencioso/)).toBeNull();
});

test("SOBRE é tecla de superfície, abre o modal e FECHAR devolve o foco a ela", async () => {
  const p = montar();
  expect(tecla("SOBRE").classList.contains("tecla-superficie")).toBe(true);
  await p.usuario.click(tecla("SOBRE"));
  expect(screen.getByRole("dialog", { name: "SOBRE O BOTÃO DA VEZ" })).not.toBeNull();
  await p.usuario.click(tecla("FECHAR"));
  expect(screen.queryByRole("dialog", { name: "SOBRE O BOTÃO DA VEZ" })).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(tecla("SOBRE")));
  expect(p.aoFechar).not.toHaveBeenCalled();
});

test("o Sobre fecha junto com o painel e não volta ao reabrir", async () => {
  const p = montar();
  await p.usuario.click(tecla("SOBRE"));
  act(() => p.mudar({ aberto: false }));
  p.mudar({ aberto: true });
  expect(screen.queryByRole("dialog", { name: "SOBRE O BOTÃO DA VEZ" })).toBeNull();
});

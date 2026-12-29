import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { DadosAvatar } from "../componentes/avatar/estilos.ts";
import * as foco from "../componentes/foco.ts";
import { type MomentoPainel, PainelJogador } from "./PainelJogador.tsx";
import {
  DICA_SILENCIOSO_IPHONE,
  SAIR_DEPOIS,
  SEM_CONEXAO_SERVIDOR,
  TROCAR_DEPOIS,
} from "./textos.ts";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36";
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
  /** O meu nome no retrato. */
  nome?: string;
};

function montar(inicial: Opcoes = {}) {
  const aoFechar = vi.fn();
  const setMudo = vi.fn();
  const enviar = vi.fn(() => true);
  const aoPedirRenomear = vi.fn();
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
          eu={{ nome: o.nome ?? "Ana", avatar: AVATAR }}
          codigo="KHEAM"
          momento={o.momento ?? "livre"}
          semServidor={o.semServidor ?? false}
          mudo={o.mudo ?? false}
          setMudo={setMudo}
          jogo={{ enviar, ultimaRecusa: null, ultimoErro: null }}
          aoPedirRenomear={aoPedirRenomear}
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
    aoPedirRenomear,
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

test("abrir foca o título e fechar devolve ao avatar, sem rolar", async () => {
  const focar = vi.spyOn(foco, "focar");
  const focus = vi.spyOn(HTMLElement.prototype, "focus");
  const p = montar({ aberto: false });
  p.mudar({ aberto: true });
  expect(focar).toHaveBeenCalledWith(titulo());
  expect(document.activeElement).toBe(titulo());
  p.mudar({ aberto: false });
  // o Radix devolve o foco num `setTimeout` depois de desmontar
  await waitFor(() => expect(focar).toHaveBeenLastCalledWith(p.refAvatar.current));
  expect(document.activeElement).toBe(p.refAvatar.current);
  for (const [opcoes] of focus.mock.calls) {
    expect(opcoes).toMatchObject({ preventScroll: true });
  }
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

test("a chave do Som liga o mudo", async () => {
  const p = montar({ mudo: false });
  const chave = screen.getByRole("switch", { name: "Som" });
  expect(chave.getAttribute("aria-checked")).toBe("true");
  await p.usuario.click(chave);
  expect(p.setMudo).toHaveBeenCalledWith(true);
  p.mudar({ mudo: true });
  expect(chave.getAttribute("aria-checked")).toBe("false");
  await p.usuario.click(chave);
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

test("na minha rodada, TROCAR NOME e SAIR travadas com o motivo; Som livre", async () => {
  const p = montar({ momento: "minhaRodada" });
  travadaCom(tecla("TROCAR NOME"), TROCAR_DEPOIS);
  travadaCom(tecla("SAIR DO JOGO"), SAIR_DEPOIS);
  await p.usuario.click(tecla("TROCAR NOME"));
  await p.usuario.click(tecla("SAIR DO JOGO"));
  expect(screen.queryByRole("textbox", { name: "NOME" })).toBeNull();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  const chave = screen.getByRole("switch", { name: "Som" });
  expect(chave.hasAttribute("disabled")).toBe(false);
  await p.usuario.click(chave);
  expect(p.setMudo).toHaveBeenCalledWith(true);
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

test("TROCAR NOME abre o formulário no painel e VOLTAR volta ao menu", async () => {
  const p = montar();
  await p.usuario.click(tecla("TROCAR NOME"));
  expect(screen.getByRole("textbox", { name: "NOME" })).not.toBeNull();
  expect(screen.queryByRole("button", { name: "CANCELAR" })).toBeNull();
  // o formulário fica no lugar do menu, dentro do painel
  expect(screen.queryByRole("button", { name: "SAIR DO JOGO" })).toBeNull();
  expect(screen.getByRole("dialog").contains(screen.getByRole("textbox"))).toBe(true);
  await p.usuario.click(tecla("VOLTAR"));
  expect(screen.queryByRole("textbox", { name: "NOME" })).toBeNull();
  expect(document.activeElement).toBe(tecla("TROCAR NOME"));
  expect(p.enviar).not.toHaveBeenCalled();
  expect(p.aoFechar).not.toHaveBeenCalled();
});

test("SALVAR no painel manda renomear e o retrato com o nome novo volta ao menu", async () => {
  const p = montar();
  await p.usuario.click(tecla("TROCAR NOME"));
  const campo = screen.getByRole("textbox", { name: "NOME" });
  await p.usuario.clear(campo);
  await p.usuario.type(campo, "Bia");
  await p.usuario.click(tecla("SALVAR"));
  expect(p.enviar).toHaveBeenCalledWith({ tipo: "renomear", nome: "Bia", avatar: AVATAR });
  expect(p.aoPedirRenomear).toHaveBeenCalledWith({ nome: "Bia", avatar: AVATAR });
  // ainda esperando o retrato: o formulário fica
  expect(screen.queryByRole("textbox", { name: "NOME" })).not.toBeNull();
  p.mudar({ nome: "Bia" });
  expect(screen.queryByRole("textbox", { name: "NOME" })).toBeNull();
  expect(document.activeElement).toBe(tecla("TROCAR NOME"));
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

test("dica do iPhone só com userAgent de iPhone", () => {
  const agente = vi.spyOn(navigator, "userAgent", "get").mockReturnValue(ANDROID);
  const p = montar();
  expect(screen.queryByText(DICA_SILENCIOSO_IPHONE)).toBeNull();
  agente.mockReturnValue(IPHONE);
  p.mudar({ aberto: false });
  p.mudar({ aberto: true });
  expect(screen.getByText(DICA_SILENCIOSO_IPHONE)).not.toBeNull();
});

test("mostra o avatar, o nome e o código do jogo", () => {
  montar();
  expect(titulo()).not.toBeNull();
  expect(screen.getByText("Jogo KHEAM")).not.toBeNull();
});

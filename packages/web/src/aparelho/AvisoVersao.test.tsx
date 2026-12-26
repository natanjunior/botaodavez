import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ATUALIZAR, ATUALIZE_O_APP_TEXTO, VERSAO_NOVA } from "../jogador/textos.ts";
import { CanalFalso } from "../teste/CanalFalso.ts";
import { AvisoVersao } from "./AvisoVersao.tsx";
import { __zerarAbas, type Abas, criarAbas } from "./abas.ts";
import "./pwa.ts";
import {
  __trocarRecarregar,
  __zerarVersao,
  definirAtualizador,
  marcarVersaoNova,
} from "./versao.ts";

const Canal = CanalFalso as unknown as typeof BroadcastChannel;

/** O texto impresso do `Aviso` (a região viva repete o mesmo texto um instante depois). */
const NO_AVISO = { selector: ".aviso-texto" } as const;
let outras: Abas[] = [];

/** Outra aba do app no mesmo navegador (a mesa, o telão). */
function outraAba(id: string): Abas {
  const a = criarAbas({ Canal, id });
  outras.push(a);
  return a;
}

beforeEach(() => {
  vi.stubGlobal("BroadcastChannel", CanalFalso);
});

afterEach(() => {
  for (const a of outras) a.fechar();
  outras = [];
  __zerarAbas();
  CanalFalso.zerar();
  __zerarVersao();
  vi.unstubAllGlobals();
});

function tecla() {
  return screen.queryByRole("button", { name: ATUALIZAR });
}

test("versão nova livre mostra o aviso com ATUALIZAR", async () => {
  const atualizar = vi.fn((_recarregar: boolean) => Promise.resolve());
  definirAtualizador(atualizar);
  marcarVersaoNova();
  render(<AvisoVersao livre semRodada precisaAtualizar={false} />);
  expect(screen.getByText(VERSAO_NOVA, NO_AVISO)).toBeDefined();
  await userEvent.click(tecla() ?? document.body);
  expect(atualizar).toHaveBeenCalledExactlyOnceWith(true);
});

test("versão nova não aparece para quem não está livre", () => {
  marcarVersaoNova();
  const { container } = render(
    <AvisoVersao livre={false} semRodada={false} precisaAtualizar={false} />,
  );
  expect(screen.queryByText(VERSAO_NOVA, NO_AVISO)).toBeNull();
  expect(tecla()).toBeNull();
  expect(container.textContent).toBe("");
});

test("o aviso some quando a rodada começa e volta depois", () => {
  marcarVersaoNova();
  const { rerender } = render(<AvisoVersao livre semRodada precisaAtualizar={false} />);
  expect(screen.getByText(VERSAO_NOVA, NO_AVISO)).toBeDefined();
  rerender(<AvisoVersao livre={false} semRodada={false} precisaAtualizar={false} />);
  expect(screen.queryByText(VERSAO_NOVA, NO_AVISO)).toBeNull();
  rerender(<AvisoVersao livre semRodada precisaAtualizar={false} />);
  expect(screen.getByText(VERSAO_NOVA, NO_AVISO)).toBeDefined();
  expect(tecla()).not.toBeNull();
});

test("com outra aba ocupada a ATUALIZAR não aparece", () => {
  marcarVersaoNova();
  const mesa = outraAba("mesa");
  mesa.definir(true);
  // esta aba abre depois e pergunta ao montar: a mesa responde que está numa rodada
  render(<AvisoVersao livre semRodada precisaAtualizar={false} />);
  expect(tecla()).toBeNull();
  expect(screen.queryByText(VERSAO_NOVA, NO_AVISO)).toBeNull();
  act(() => mesa.definir(false));
  expect(screen.getByText(VERSAO_NOVA, NO_AVISO)).toBeDefined();
  expect(tecla()).not.toBeNull();
});

test("esta aba conta às outras se está ocupada", () => {
  const telao = outraAba("telao");
  const { rerender, unmount } = render(
    <AvisoVersao livre={false} semRodada={false} precisaAtualizar={false} />,
  );
  expect(telao.outraOcupada()).toBe(true);
  rerender(<AvisoVersao livre semRodada precisaAtualizar={false} />);
  expect(telao.outraOcupada()).toBe(false);
  rerender(<AvisoVersao livre={false} semRodada={false} precisaAtualizar={false} />);
  expect(telao.outraOcupada()).toBe(true);
  // a tela que sai (outra rota) não deixa a aba presa como ocupada
  unmount();
  expect(telao.outraOcupada()).toBe(false);
});

test("precisaAtualizar aparece também para o escalado fora da rodada, e nunca na rodada", () => {
  marcarVersaoNova();
  // o escalado entre as rodadas: não está livre, mas sem a versão nova o jogo não anda
  const { rerender } = render(<AvisoVersao livre={false} semRodada precisaAtualizar />);
  expect(screen.getByText(ATUALIZE_O_APP_TEXTO, NO_AVISO)).toBeDefined();
  expect(screen.queryByText(VERSAO_NOVA, NO_AVISO)).toBeNull();
  expect(tecla()).not.toBeNull();
  rerender(<AvisoVersao livre={false} semRodada={false} precisaAtualizar />);
  expect(screen.queryByText(ATUALIZE_O_APP_TEXTO, NO_AVISO)).toBeNull();
  expect(tecla()).toBeNull();
  rerender(<AvisoVersao livre={false} semRodada precisaAtualizar />);
  expect(screen.getByText(ATUALIZE_O_APP_TEXTO, NO_AVISO)).toBeDefined();
});

test("precisaAtualizar sem versão esperando mostra só o texto", () => {
  render(<AvisoVersao livre semRodada precisaAtualizar />);
  expect(screen.getByText(ATUALIZE_O_APP_TEXTO, NO_AVISO)).toBeDefined();
  expect(tecla()).toBeNull();
  // a versão nova chega depois: a tecla aparece sozinha
  act(() => marcarVersaoNova());
  expect(tecla()).not.toBeNull();
});

test("vite:preloadError mostra o aviso de atualizar e não deixa a página quebrar", async () => {
  const recarregar = vi.fn();
  __trocarRecarregar(recarregar);
  render(<AvisoVersao livre semRodada precisaAtualizar={false} />);
  expect(screen.queryByText(ATUALIZE_O_APP_TEXTO, NO_AVISO)).toBeNull();
  const evento = new Event("vite:preloadError", { cancelable: true });
  act(() => {
    window.dispatchEvent(evento);
  });
  expect(evento.defaultPrevented).toBe(true);
  expect(screen.getByText(ATUALIZE_O_APP_TEXTO, NO_AVISO)).toBeDefined();
  // sem versão esperando, a ATUALIZAR recarrega a página (o SW serve o index.html novo)
  await userEvent.click(tecla() ?? document.body);
  expect(recarregar).toHaveBeenCalledTimes(1);
});

test("app quebrado com outra aba ocupada mostra só o texto", () => {
  const mesa = outraAba("mesa");
  mesa.definir(true);
  render(<AvisoVersao livre semRodada precisaAtualizar={false} />);
  act(() => {
    window.dispatchEvent(new Event("vite:preloadError", { cancelable: true }));
  });
  expect(screen.getByText(ATUALIZE_O_APP_TEXTO, NO_AVISO)).toBeDefined();
  expect(tecla()).toBeNull();
});

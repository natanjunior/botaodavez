import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { guardarPerfil, lerPerfil } from "../aparelho/perfil.ts";
import type { ErroContado, RecusaContada } from "../conexao/useJogo.ts";
import { ModuloAguardando } from "./ModuloAguardando.tsx";
import { TelaEntrar } from "./TelaEntrar.tsx";

type Props = Parameters<typeof TelaEntrar>[0];

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "onLine");
});

function montar(
  p: {
    motivo?: Props["motivo"];
    codigo?: string;
    ultimaRecusa?: RecusaContada | null;
    ultimoErro?: ErroContado | null;
  } = {},
) {
  const enviar = vi.fn(() => true);
  const aoTrocarPessoa = vi.fn();
  const aoJogoEncerrado = vi.fn();
  function tela(recusa: RecusaContada | null, erro: ErroContado | null) {
    return (
      <TelaEntrar
        cabecalho={{ codigo: p.codigo ?? "K7M4Q", nomeJogo: "Natal 2026" }}
        motivo={p.motivo ?? "novo"}
        jogo={{ enviar, ultimaRecusa: recusa, ultimoErro: erro }}
        aoTrocarPessoa={aoTrocarPessoa}
        aoJogoEncerrado={aoJogoEncerrado}
      />
    );
  }
  const r = render(tela(p.ultimaRecusa ?? null, p.ultimoErro ?? null));
  return {
    enviar,
    aoTrocarPessoa,
    aoJogoEncerrado,
    usuario: userEvent.setup(),
    responder(recusa: RecusaContada | null, erro: ErroContado | null = null) {
      r.rerender(tela(recusa, erro));
    },
  };
}

const campoNome = () => screen.getByRole<HTMLInputElement>("textbox", { name: "NOME" });
const teclaEntrar = () => screen.getByRole("button", { name: "ENTRAR" });
const travada = () => teclaEntrar().getAttribute("aria-disabled") === "true";
const TECLA_OUTRA = "NÃO É VOCÊ? ENTRAR COMO OUTRA PESSOA";

/** `a` vem antes de `b` na ordem do documento. */
function antes(a: Node, b: Node): boolean {
  return Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
}

test("CEN-13 · ENTRAR travado sem nome, com o motivo", async () => {
  const { enviar, usuario } = montar();
  expect(travada()).toBe(true);
  expect(screen.getByText("Escreve seu nome")).toBeDefined();
  await usuario.click(teclaEntrar());
  await usuario.type(campoNome(), "  {Enter}");
  expect(enviar).not.toHaveBeenCalled();
});

test("o título é ENTRAR NO JOGO · KHEAM", () => {
  montar({ codigo: "KHEAM" });
  expect(screen.getByRole("heading", { name: "ENTRAR NO JOGO · KHEAM" })).toBeDefined();
  // a barra do topo, sem a tecla do avatar: ainda não há ninguém no jogo
  expect(screen.getByRole("heading", { level: 1, name: "Botão da Vez" })).toBeDefined();
  expect(screen.queryByRole("button", { name: /^Menu de/ })).toBeNull();
});

test("DJ-09 · o erro de nome repetido fica entre o campo e ENTRAR", async () => {
  const { usuario, responder } = montar();
  await usuario.type(campoNome(), "Ana");
  await usuario.click(teclaEntrar());
  responder({ codigo: "nomeEmUso", n: 1 });
  const erro = screen.getByText("Já tem alguém com o nome Ana nesse jogo. Escolhe outro nome.");
  expect(antes(campoNome(), erro)).toBe(true);
  expect(antes(erro, teclaEntrar())).toBe(true);
});

// Digitar 21 emojis tecla por tecla leva ~5 s com a suíte inteira rodando: o prazo é folgado.
test("nome com emoji é contado em grafemas; acima de 20, Até 20 letras", async () => {
  const { usuario } = montar();
  expect(campoNome().maxLength).toBe(400);
  await usuario.type(campoNome(), "Vó 👵🏽");
  expect(travada()).toBe(false);
  await usuario.clear(campoNome());
  await usuario.type(campoNome(), "👵🏽".repeat(21));
  expect(travada()).toBe(true);
  expect(screen.getByText("Até 20 letras")).toBeDefined();
}, 20_000);

test("nome sem caractere visível trava com Esse nome não vale", async () => {
  const { usuario } = montar();
  await usuario.type(campoNome(), "!!!");
  expect(travada()).toBe(true);
  expect(screen.getByText("Esse nome não vale. Tenta outro.")).toBeDefined();
});

test("CEN-07 · perfil guardado preenche nome e avatar", () => {
  guardarPerfil({ nome: "Ana", avatar: { estilo: "fun-emoji", semente: "Cocada" } });
  montar();
  expect(campoNome().value).toBe("Ana");
  expect(screen.getByRole("radio", { checked: true }).getAttribute("value")).toBe("Cocada");
  expect(travada()).toBe(false);
});

test("ENTRAR manda pedirEntrada e guarda o perfil", async () => {
  const { enviar, usuario } = montar();
  await usuario.type(campoNome(), "  Ana  ");
  await usuario.click(screen.getByRole("radio", { name: "Avatar 2" }));
  await usuario.click(teclaEntrar());
  const avatar = { estilo: "fun-emoji", semente: expect.any(String) };
  expect(enviar).toHaveBeenCalledExactlyOnceWith({ tipo: "pedirEntrada", nome: "Ana", avatar });
  expect(lerPerfil()).toEqual({ nome: "Ana", avatar });
  // Sem resposta ainda, o segundo toque não repete o pedido.
  await usuario.click(teclaEntrar());
  expect(enviar).toHaveBeenCalledTimes(1);
});

test("sem resposta, ENTRAR destrava sozinho depois de um tempo", () => {
  vi.useFakeTimers();
  try {
    guardarPerfil({ nome: "Ana", avatar: { estilo: "fun-emoji", semente: "Cocada" } });
    montar();
    act(() => teclaEntrar().click());
    expect(travada()).toBe(true);
    act(() => vi.advanceTimersByTime(5000));
    expect(travada()).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});

test("CEN-12 · nomeEmUso aparece no campo e some ao editar", async () => {
  const { usuario, responder } = montar();
  await usuario.type(campoNome(), "Ana");
  await usuario.click(teclaEntrar());
  responder({ codigo: "nomeEmUso", n: 1 });
  const texto = "Já tem alguém com o nome Ana nesse jogo. Escolhe outro nome.";
  expect(screen.getByText(texto)).toBeDefined();
  expect(campoNome().getAttribute("aria-invalid")).toBe("true");
  expect(travada()).toBe(false);
  await usuario.type(campoNome(), "1");
  expect(screen.queryByText(texto)).toBeNull();
});

test("recusa nomeInvalido aparece no campo", async () => {
  const { usuario, responder } = montar();
  await usuario.type(campoNome(), "Ana");
  await usuario.click(teclaEntrar());
  responder({ codigo: "nomeInvalido", n: 1 });
  expect(screen.getByText("Esse nome não vale. Tenta outro.")).toBeDefined();
});

test("recusa de antes do envio não aparece", async () => {
  const { usuario } = montar({ ultimaRecusa: { codigo: "nomeEmUso", n: 1 } });
  await usuario.type(campoNome(), "Ana");
  expect(screen.queryByText(/Já tem alguém/)).toBeNull();
  await usuario.click(teclaEntrar());
  expect(screen.queryByText(/Já tem alguém/)).toBeNull();
});

test("erro limite mostra o aviso e ENTRAR destrava", async () => {
  const { usuario, responder } = montar();
  await usuario.type(campoNome(), "Ana");
  await usuario.click(teclaEntrar());
  expect(travada()).toBe(true);
  responder(null, { erro: "limite", n: 1 });
  const aviso = screen.getByText("Muita gente entrando agora. Tenta de novo em instantes.");
  // como na main: depois de ENTRAR
  expect(antes(teclaEntrar(), aviso)).toBe(true);
  expect(travada()).toBe(false);
});

test("os avisos da TelaJogo ficam logo abaixo da barra, antes do recusado", () => {
  render(
    <TelaEntrar
      cabecalho={{ codigo: "K7M4Q", nomeJogo: "Natal 2026" }}
      motivo="recusado"
      jogo={{ enviar: vi.fn(), ultimaRecusa: null, ultimoErro: null }}
      aoTrocarPessoa={vi.fn()}
      aoJogoEncerrado={vi.fn()}
      avisos={<p>aviso de cima</p>}
    />,
  );
  const barra = screen.getByRole("heading", { level: 1 });
  const aviso = screen.getByText("aviso de cima");
  const recusado = document.querySelector(".aviso") as Element;
  expect(antes(barra, aviso)).toBe(true);
  expect(antes(aviso, recusado)).toBe(true);
  expect(antes(recusado, campoNome())).toBe(true);
});

test("outros erros não aparecem na tela: só o console", async () => {
  const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
  const { usuario, responder, aoJogoEncerrado } = montar();
  await usuario.type(campoNome(), "Ana");
  await usuario.click(teclaEntrar());
  responder({ codigo: "jaPendente", n: 1 });
  expect(aviso).not.toHaveBeenCalled();
  await usuario.click(teclaEntrar());
  responder({ codigo: "semPermissao", n: 2 }, { erro: "interno", n: 1 });
  expect(aviso.mock.calls.flat()).toContain("semPermissao");
  expect(aviso.mock.calls.flat()).toContain("interno");
  expect(aoJogoEncerrado).not.toHaveBeenCalled();
});

test("CEN-62 · recusado mostra o aviso e o formulário", () => {
  montar({ motivo: "recusado" });
  expect(screen.getByText("O organizador não aceitou sua entrada")).toBeDefined();
  expect(campoNome()).toBeDefined();
});

test("CEN-19 · removido mostra Você saiu do jogo", () => {
  montar({ motivo: "removido" });
  expect(screen.getByText("Você saiu do jogo")).toBeDefined();
  expect(campoNome()).toBeDefined();
});

test("CEN-16 · entrar como outra pessoa pede confirmação e chama aoTrocarPessoa", async () => {
  guardarPerfil({ nome: "Ana", avatar: { estilo: "fun-emoji", semente: "Cocada" } });
  const { usuario, aoTrocarPessoa } = montar({ motivo: "saiu" });
  await usuario.click(screen.getByRole("button", { name: TECLA_OUTRA }));
  expect(screen.getByRole("alertdialog", { name: "Entrar como outra pessoa?" })).toBeDefined();
  expect(
    screen.getByText("Este celular vai entrar como uma pessoa nova, em todos os jogos"),
  ).toBeDefined();
  expect(aoTrocarPessoa).not.toHaveBeenCalled();
  await usuario.click(screen.getByRole("button", { name: "TROCAR" }));
  expect(aoTrocarPessoa).toHaveBeenCalledOnce();
});

test("CEN-16 · sem perfil, a tecla de outra pessoa não aparece", () => {
  montar();
  expect(screen.queryByRole("button", { name: TECLA_OUTRA })).toBeNull();
});

test("recusa jogoEncerrado chama aoJogoEncerrado", async () => {
  const { usuario, responder, aoJogoEncerrado } = montar();
  await usuario.type(campoNome(), "Ana");
  await usuario.click(teclaEntrar());
  responder({ codigo: "jogoEncerrado", n: 1 });
  expect(aoJogoEncerrado).toHaveBeenCalledOnce();
});

test("CEN-06 · aguardando mostra o nome com o avatar", () => {
  render(<ModuloAguardando nome="Ana" avatar={{ estilo: "fun-emoji", semente: "Cocada" }} />);
  expect(screen.getByText("Aguardando o organizador aceitar…")).toBeDefined();
  expect(screen.getByText("Ana")).toBeDefined();
});

test("um card só, NOME, AVATAR e ENTRAR", () => {
  montar();
  const cards = document.querySelectorAll("section.bloco");
  expect(cards).toHaveLength(1);
  const avatar = screen.getByRole("group", { name: "AVATAR" });
  for (const peca of [campoNome(), avatar, teclaEntrar()]) {
    expect(cards[0]?.contains(peca)).toBe(true);
  }
  expect(antes(campoNome(), avatar)).toBe(true);
  expect(antes(avatar, teclaEntrar())).toBe(true);
  expect(teclaEntrar().classList.contains("tecla-laranja")).toBe(true);
  expect(teclaEntrar().classList.contains("tecla-g")).toBe(true);
});

test("não tem INSTALAR nem o crédito dos avatares", () => {
  const { container } = render(
    <TelaEntrar
      cabecalho={{ codigo: "K7M4Q", nomeJogo: "Natal 2026" }}
      motivo="novo"
      jogo={{ enviar: vi.fn(), ultimaRecusa: null, ultimoErro: null }}
      aoTrocarPessoa={vi.fn()}
      aoJogoEncerrado={vi.fn()}
    />,
  );
  const evento = Object.assign(new Event("beforeinstallprompt"), { prompt: vi.fn() });
  act(() => {
    window.dispatchEvent(evento);
  });
  expect(screen.queryByRole("button", { name: "INSTALAR O APP" })).toBeNull();
  expect(container.textContent).not.toContain("Adaptado de");
});

test("NÃO É VOCÊ? continua onde estava", () => {
  guardarPerfil({ nome: "Ana", avatar: { estilo: "fun-emoji", semente: "Cocada" } });
  montar();
  const outra = screen.getByRole("button", { name: TECLA_OUTRA });
  const card = document.querySelector("section.bloco") as HTMLElement;
  expect(card.contains(outra)).toBe(false);
  expect(antes(card, outra)).toBe(true);
});

test("o avatar não tem o selo do relógio", () => {
  const { container } = render(
    <ModuloAguardando nome="Ana" avatar={{ estilo: "fun-emoji", semente: "Cocada" }} />,
  );
  expect(container.querySelector(".mensagem-figura .avatar")).not.toBeNull();
  expect(container.querySelector(".mensagem-icone")).toBeNull();
});

test("TelaEntrar offline trava ENTRAR com Sem internet", async () => {
  Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
  const { enviar, usuario } = montar();
  await usuario.type(campoNome(), "Ana{Enter}");
  await usuario.click(teclaEntrar());
  expect(travada()).toBe(true);
  expect(screen.getByText("Sem internet", { selector: ".tecla-motivo" })).toBeDefined();
  expect(screen.getByText("Sem internet", { selector: ".aviso-texto" })).toBeDefined();
  expect(enviar).not.toHaveBeenCalled();

  act(() => {
    Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
    window.dispatchEvent(new Event("online"));
  });
  expect(travada()).toBe(false);
  expect(screen.queryByText("Sem internet", { selector: ".aviso-texto" })).toBeNull();
});

import { criarJogo, projetar, type Retrato } from "@bdv/domain";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { QrCode } from "../componentes/QrCode.tsx";
import { ProvedorToast } from "../componentes/Toast.tsx";
import type { ApiJogos } from "./api.ts";
import { BlocoJogo } from "./BlocoJogo.tsx";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;
type PropsBloco = Parameters<typeof BlocoJogo>[0];

const ORIGEM = "http://botao.local";
const SEGREDO = "segredo-do-telao-123";
const LINK = `${ORIGEM}/t/K7M4Q#${SEGREDO}`;
const SEGREDO_NOVO = "outro-segredo-456";
const LINK_NOVO = `${ORIGEM}/t/K7M4Q#${SEGREDO_NOVO}`;
/** O texto impresso do `Aviso` (a região viva repete o mesmo texto um instante depois). */
const AVISO = { selector: ".aviso-texto" } as const;
const NOME_RUIM = "Esse nome não vale. Tenta outro (até 40 letras).";

function retratoJogo(): RetratoJogo {
  const r = projetar(criarJogo({ codigo: "K7M4Q", nome: "Natal 2026" }), { tipo: "organizador" });
  if (r.tipo !== "jogo") throw new Error(r.tipo);
  return r;
}

function apiFalsa(parcial: Partial<ApiJogos> = {}): ApiJogos {
  const nunca = () => new Promise<never>(() => {});
  return {
    listar: vi.fn(nunca),
    criar: vi.fn(nunca),
    apagar: vi.fn(nunca),
    linkTelao: vi.fn(async () => ({ ok: true as const, valor: LINK })),
    trocarLinkTelao: vi.fn(async () => ({ ok: true as const, valor: LINK_NOVO })),
    ...parcial,
  };
}

async function montar(parcial: Partial<PropsBloco> = {}) {
  const props: PropsBloco = {
    retrato: retratoJogo(),
    api: apiFalsa(),
    comandar: vi.fn(() => true),
    nomeInvalido: null,
    semConexao: null,
    rodadaEmAndamento: false,
    origem: ORIGEM,
    ...parcial,
  };
  const tela = render(<BlocoJogo {...props} />, { wrapper: ProvedorToast });
  // o link do telão chega depois da montagem
  await act(async () => {});
  const mudar = (novas: Partial<PropsBloco>) => {
    Object.assign(props, novas);
    tela.rerender(<BlocoJogo {...props} />);
  };
  return { ...tela, props, mudar };
}

const tecla = (nome: string) => screen.getByRole("button", { name: nome });
const semTecla = (nome: string) => screen.queryByRole("button", { name: nome });
const tocar = (nome: string) => act(async () => fireEvent.click(tecla(nome)));
const campoNome = () => screen.getByRole("textbox", { name: "NOME DO JOGO" }) as HTMLInputElement;
const digitar = (texto: string) => fireEvent.change(campoNome(), { target: { value: texto } });

function comClipboard(writeText: (texto: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "clipboard");
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test("CEN-02 · código e QR com o link dos jogadores", async () => {
  await montar();
  expect(screen.getByRole("img", { name: "Código do jogo: K 7 M 4 Q" })).toBeDefined();
  const qr = screen.getByRole("img", { name: "QR para entrar no jogo" });
  const esperado = render(<QrCode valor={`${ORIGEM}/K7M4Q`} rotulo="esperado" />);
  expect(qr.querySelector("path")?.getAttribute("d")).toBe(
    esperado.container.querySelector("path")?.getAttribute("d"),
  );
  expect(screen.getByText(`${ORIGEM}/K7M4Q`)).toBeDefined();
});

test("sem origem, o link usa a origem da página", async () => {
  render(
    <BlocoJogo
      retrato={retratoJogo()}
      api={apiFalsa()}
      comandar={() => true}
      nomeInvalido={null}
      semConexao={null}
      rodadaEmAndamento={false}
    />,
    { wrapper: ProvedorToast },
  );
  await act(async () => {});
  expect(screen.getByText(`${window.location.origin}/K7M4Q`)).toBeDefined();
});

test("um código só na coluna", async () => {
  const { container } = await montar();
  expect(screen.getAllByRole("img", { name: "Código do jogo: K 7 M 4 Q" })).toHaveLength(1);
  expect(container.querySelector(".codigo-legivel")).toBeNull();
});

test("COPIAR CÓDIGO copia o código do retrato", async () => {
  const writeText = vi.fn(async () => {});
  comClipboard(writeText);
  await montar();
  await tocar("COPIAR CÓDIGO");
  expect(writeText).toHaveBeenCalledWith("K7M4Q");
  expect(screen.getByText("Código copiado")).toBeDefined();
});

test("ENCERRAR JOGO é cinza-clara e fica depois da divisão", async () => {
  const { container } = await montar();
  const encerrar = tecla("ENCERRAR JOGO");
  expect(encerrar.className).toContain("tecla-cinza-clara");
  const divisao = container.querySelector("hr.jogo-divisao");
  expect(divisao).not.toBeNull();
  expect(
    (divisao as Element).compareDocumentPosition(encerrar) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});

test("RENOMEAR abre o campo ali e foca", async () => {
  await montar();
  await tocar("RENOMEAR");
  expect(document.activeElement).toBe(campoNome());
});

test("COPIAR LINK usa a Clipboard API e mostra Link copiado", async () => {
  vi.useFakeTimers();
  const writeText = vi.fn(async () => {});
  comClipboard(writeText);
  await montar();
  await tocar("COPIAR LINK");
  expect(writeText).toHaveBeenCalledWith(`${ORIGEM}/K7M4Q`);
  expect(screen.getByText("Link copiado")).toBeDefined();
  expect(screen.queryByRole("textbox")).toBeNull();
  act(() => vi.advanceTimersByTime(2999));
  expect(screen.getByText("Link copiado")).toBeDefined();
  act(() => vi.advanceTimersByTime(1));
  expect(screen.queryByText("Link copiado")).toBeNull();
});

function esperarSelecionado(rotulo: string, link: string) {
  const campo = screen.getByRole("textbox", { name: rotulo }) as HTMLInputElement;
  expect(campo.value).toBe(link);
  expect(campo.readOnly).toBe(true);
  expect(document.activeElement).toBe(campo);
  expect([campo.selectionStart, campo.selectionEnd]).toEqual([0, link.length]);
}

test("sem Clipboard API, o link fica selecionado num campo", async () => {
  await montar();
  await tocar("COPIAR LINK");
  esperarSelecionado("LINK PARA ENTRAR", `${ORIGEM}/K7M4Q`);
  expect(screen.queryByText("Link copiado")).toBeNull();
});

test("com a Clipboard API recusando, o link também fica no campo", async () => {
  comClipboard(() => Promise.reject(new Error("negado")));
  await montar();
  await tocar("COPIAR LINK");
  esperarSelecionado("LINK PARA ENTRAR", `${ORIGEM}/K7M4Q`);
});

test("CEN-03 · RENOMEAR manda renomearJogo e fecha na hora", async () => {
  const { props } = await montar();
  await tocar("RENOMEAR");
  expect(campoNome().value).toBe("Natal 2026");
  expect(document.activeElement).toBe(campoNome());
  digitar("Natal da família");
  await tocar("SALVAR");
  expect(props.comandar).toHaveBeenCalledExactlyOnceWith({
    tipo: "renomearJogo",
    nome: "Natal da família",
  });
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(document.activeElement).toBe(tecla("RENOMEAR"));
});

test("CANCELAR fecha sem mandar nada", async () => {
  const { props } = await montar();
  await tocar("RENOMEAR");
  digitar("Outro");
  await tocar("CANCELAR");
  expect(props.comandar).not.toHaveBeenCalled();
  expect(screen.queryByRole("textbox")).toBeNull();
  await tocar("RENOMEAR");
  expect(campoNome().value).toBe("Natal 2026");
});

test("nomeInvalido reabre o bloco com o texto enviado e o erro", async () => {
  // uma recusa antiga não reabre nada
  const { mudar } = await montar({ nomeInvalido: 2 });
  expect(screen.queryByRole("textbox")).toBeNull();
  await tocar("RENOMEAR");
  expect(screen.queryByText(NOME_RUIM)).toBeNull();
  digitar("   ");
  await tocar("SALVAR");
  expect(screen.queryByRole("textbox")).toBeNull();
  act(() => mudar({ nomeInvalido: 3 }));
  expect(campoNome().value).toBe("   ");
  expect(campoNome().getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByText(NOME_RUIM)).toBeDefined();
  await tocar("CANCELAR");
  await tocar("RENOMEAR");
  expect(screen.queryByText(NOME_RUIM)).toBeNull();
});

test("mandar o mesmo nome fecha e não prende o bloco", async () => {
  const { props, mudar } = await montar({ nomeInvalido: 2 });
  await tocar("RENOMEAR");
  await tocar("SALVAR");
  expect(props.comandar).toHaveBeenCalledWith({ tipo: "renomearJogo", nome: "Natal 2026" });
  act(() => mudar({ retrato: retratoJogo() }));
  expect(screen.queryByRole("textbox")).toBeNull();
  await tocar("RENOMEAR");
  expect(campoNome().value).toBe("Natal 2026");
});

test("se o envio não sai, o campo continua aberto com o texto", async () => {
  await montar({ comandar: vi.fn(() => false) });
  await tocar("RENOMEAR");
  digitar("Natal da família");
  await tocar("SALVAR");
  expect(campoNome().value).toBe("Natal da família");
});

test("D-80 · ABRIR TELÃO chama window.open com noopener e não há href com o segredo", async () => {
  const abrir = vi.spyOn(window, "open").mockReturnValue(null);
  const { props, container } = await montar();
  expect(props.api.linkTelao).toHaveBeenCalledWith("K7M4Q");
  await tocar("ABRIR TELÃO");
  expect(abrir).toHaveBeenCalledExactlyOnceWith(LINK, "_blank", "noopener,noreferrer");
  expect(container.innerHTML).not.toContain(SEGREDO);
  expect(container.querySelector("a[href*='/t/']")).toBeNull();
  expect(JSON.stringify(localStorage)).not.toContain(SEGREDO);
});

test("COPIAR LINK DO TELÃO sem Clipboard mostra o link só a pedido", async () => {
  const { container } = await montar();
  expect(container.innerHTML).not.toContain(SEGREDO);
  expect(screen.queryByRole("textbox")).toBeNull();
  await tocar("COPIAR LINK DO TELÃO");
  esperarSelecionado("LINK DO TELÃO", LINK);
});

test("COPIAR LINK DO TELÃO com Clipboard copia sem pôr o segredo no DOM", async () => {
  const writeText = vi.fn(async () => {});
  comClipboard(writeText);
  const { container } = await montar();
  await tocar("COPIAR LINK DO TELÃO");
  expect(writeText).toHaveBeenCalledWith(LINK);
  expect(screen.getByText("Link copiado")).toBeDefined();
  expect(container.innerHTML).not.toContain(SEGREDO);
});

test("sem o link do telão, as teclas que dependem dele travam com o texto do erro", async () => {
  const abrir = vi.spyOn(window, "open").mockReturnValue(null);
  const writeText = vi.fn(async () => {});
  comClipboard(writeText);
  await montar({
    api: apiFalsa({
      linkTelao: vi.fn(async () => ({ ok: false as const, erro: "limite" as const })),
    }),
  });
  const texto = screen.getByText("Muitos pedidos seguidos. Espera um pouco.");
  for (const nome of ["ABRIR TELÃO", "COPIAR LINK DO TELÃO", "TROCAR LINK DO TELÃO"]) {
    expect(tecla(nome).getAttribute("aria-disabled")).toBe("true");
    expect(tecla(nome).getAttribute("aria-describedby")).toBe(texto.id);
    await tocar(nome);
  }
  expect(abrir).not.toHaveBeenCalled();
  expect(writeText).not.toHaveBeenCalled();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("D-53 · TROCAR LINK DO TELÃO pede confirmação e guarda o link novo", async () => {
  const abrir = vi.spyOn(window, "open").mockReturnValue(null);
  const { props, container } = await montar();
  await tocar("COPIAR LINK DO TELÃO");
  await tocar("TROCAR LINK DO TELÃO");
  expect(screen.getByText("Trocar o link do telão?")).toBeDefined();
  expect(
    screen.getByText("O telão aberto agora sai do ar e só volta com o link novo."),
  ).toBeDefined();
  expect(props.api.trocarLinkTelao).not.toHaveBeenCalled();
  await tocar("TROCAR");
  expect(props.api.trocarLinkTelao).toHaveBeenCalledExactlyOnceWith("K7M4Q");
  // o campo com o link velho sai da tela: o novo só vai para o DOM se pedirem
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(container.innerHTML).not.toContain(SEGREDO_NOVO);
  await tocar("ABRIR TELÃO");
  expect(abrir).toHaveBeenCalledWith(LINK_NOVO, "_blank", "noopener,noreferrer");
});

test("TROCAR que falha mostra o erro e relê o link que vale", async () => {
  const abrir = vi.spyOn(window, "open").mockReturnValue(null);
  const linkTelao = vi
    .fn<ApiJogos["linkTelao"]>()
    .mockResolvedValueOnce({ ok: true, valor: LINK })
    .mockResolvedValue({ ok: true, valor: LINK_NOVO });
  await montar({
    api: apiFalsa({
      linkTelao,
      trocarLinkTelao: vi.fn(async () => ({ ok: false as const, erro: "outro" as const })),
    }),
  });
  await tocar("TROCAR LINK DO TELÃO");
  await tocar("TROCAR");
  expect(screen.getByText("Algo deu errado. Tenta de novo.", AVISO)).toBeDefined();
  await tocar("ABRIR TELÃO");
  expect(abrir).toHaveBeenCalledWith(LINK_NOVO, "_blank", "noopener,noreferrer");
});

test("CEN-54 · ENCERRAR pede confirmação e manda encerrar", async () => {
  const { props } = await montar();
  await tocar("ENCERRAR JOGO");
  expect(screen.getByText("Encerrar o Natal 2026?")).toBeDefined();
  expect(
    screen.getByText(
      "Os celulares e o telão mostram o FIM DE JOGO, e ninguém mais entra. Isso não dá para desfazer.",
    ),
  ).toBeDefined();
  expect(props.comandar).not.toHaveBeenCalled();
  await tocar("ENCERRAR");
  expect(props.comandar).toHaveBeenCalledExactlyOnceWith({ tipo: "encerrar" });
  expect(semTecla("ENCERRAR")).toBeNull();
});

test("com rodada em andamento, a consequência avisa que ela para", async () => {
  await montar({ rodadaEmAndamento: true });
  await tocar("ENCERRAR JOGO");
  expect(
    screen.getByText(
      "Os celulares e o telão mostram o FIM DE JOGO, e ninguém mais entra. Isso não dá para desfazer. A rodada em andamento para sem vencedor.",
    ),
  ).toBeDefined();
});

test("sem conexão, RENOMEAR, SALVAR e ENCERRAR travam com o motivo", async () => {
  const motivo = "Sem conexão com o servidor";
  const { props, mudar } = await montar();
  await tocar("RENOMEAR");
  act(() => mudar({ semConexao: motivo }));
  for (const nome of ["SALVAR", "ENCERRAR JOGO"]) {
    expect(tecla(nome).getAttribute("aria-disabled")).toBe("true");
    await tocar(nome);
  }
  expect(screen.queryByRole("alertdialog")).toBeNull();
  // Enter no campo também não passa
  act(() => fireEvent.submit(campoNome().closest("form") as HTMLFormElement));
  await tocar("CANCELAR");
  expect(tecla("RENOMEAR").getAttribute("aria-disabled")).toBe("true");
  await tocar("RENOMEAR");
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.getAllByText(motivo)).toHaveLength(2);
  expect(props.comandar).not.toHaveBeenCalled();
});

test("E5 T9 · FECHAR tira o link do telão do DOM", async () => {
  await montar();
  await tocar("COPIAR LINK DO TELÃO");
  expect(document.body.innerHTML).toContain(SEGREDO);
  await tocar("FECHAR");
  expect(screen.queryByText(LINK)).toBeNull();
  expect(screen.queryByRole("textbox", { name: "LINK DO TELÃO" })).toBeNull();
  expect(document.body.innerHTML).not.toContain(SEGREDO);
  expect(semTecla("FECHAR")).toBeNull();
  // o foco não cai no `body` junto com a tecla
  expect(document.activeElement).toBe(tecla("COPIAR LINK DO TELÃO"));
});

test("depois de FECHAR, ABRIR TELÃO continua abrindo o link", async () => {
  const abrir = vi.spyOn(window, "open").mockReturnValue(null);
  await montar();
  await tocar("COPIAR LINK DO TELÃO");
  await tocar("FECHAR");
  await tocar("ABRIR TELÃO");
  expect(abrir).toHaveBeenCalledWith(LINK, "_blank", "noopener,noreferrer");
});

test("o nome do jogo aparece uma vez na página", async () => {
  await montar();
  expect(screen.getAllByText("Natal 2026")).toHaveLength(1);
  expect(screen.getByRole("heading", { level: 1, name: "Natal 2026" })).toBeDefined();
});

function esperarCinzaClaraP() {
  for (const botao of screen.getAllByRole("button")) {
    expect(botao.classList, botao.textContent ?? "").toContain("tecla-cinza-clara");
    expect(botao.classList, botao.textContent ?? "").toContain("tecla-p");
  }
}

test("todas as teclas do card são cinza-clara e altura p", async () => {
  await montar();
  esperarCinzaClaraP();
  // as que só aparecem depois: SALVAR, CANCELAR e o FECHAR do link à mão
  await tocar("COPIAR LINK DO TELÃO");
  await tocar("RENOMEAR");
  expect(tecla("SALVAR")).toBeDefined();
  expect(tecla("FECHAR")).toBeDefined();
  esperarCinzaClaraP();
});

test("ENCERRAR JOGO é cinza-clara", async () => {
  await montar();
  expect(tecla("ENCERRAR JOGO").classList).toContain("tecla-cinza-clara");
});

test('COPIAR LINK mostra o toast "Link copiado"', async () => {
  comClipboard(vi.fn(async () => {}));
  await montar();
  await tocar("COPIAR LINK");
  expect(screen.getByText("Link copiado").closest(".toast")).not.toBeNull();
});

test("o link do QR usa a origem da main", async () => {
  render(
    <BlocoJogo
      retrato={retratoJogo()}
      api={apiFalsa()}
      comandar={() => true}
      nomeInvalido={null}
      semConexao={null}
      rodadaEmAndamento={false}
    />,
    { wrapper: ProvedorToast },
  );
  await act(async () => {});
  expect(screen.getByText(`${window.location.origin}/K7M4Q`)).toBeDefined();
});

/**
 * A mesa inteira para os testes dos blocos que dependem da conexão (Task 10): a `TelaMesa` dentro
 * da `PaginaOrganizador`, com um `WebSocketFalso` e uma `ApiJogos` que nunca responde.
 */
import {
  criarJogo,
  type JogadorVisivel,
  type MensagemServidor,
  type PedidoVisivel,
  projetar,
  type Recusa,
  type Retrato,
} from "@bdv/domain";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, render, waitFor } from "@testing-library/react";
import { expect, vi } from "vitest";
import { esquecerMemorias } from "../jogador/memoriaDaPagina.ts";
import { mesaLarga } from "../teste/larguraDaMesa.ts";
import { WebSocketFalso } from "../teste/WebSocketFalso.ts";
import type { ApiJogos } from "./api.ts";
import { PaginaOrganizador } from "./PaginaOrganizador.tsx";
import type { EstadoSessao, Sessao } from "./sessao.ts";
import { trocarSessaoDaPagina } from "./sessaoDaPagina.ts";
import { TelaMesa } from "./TelaMesa.tsx";

export type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

const COM: EstadoSessao = { tipo: "com", email: "o@x.com" };
const SESSAO: Sessao = {
  entrar: async () => "ok",
  sair: async () => {},
  jwt: async () => "jwt-1",
  renovar: async () => "jwt-2",
  estado: () => COM,
  assinar: () => () => {},
};

function apiFalsa(): ApiJogos {
  const nunca = () => new Promise<never>(() => {});
  return {
    listar: vi.fn(nunca),
    criar: vi.fn(nunca),
    apagar: vi.fn(nunca),
    linkTelao: vi.fn(nunca),
    trocarLinkTelao: vi.fn(nunca),
  };
}

/** A da sidebar: a mesma a cada render (uma nova faria a lista reler). */
const API_DA_SIDEBAR = apiFalsa();

export function retratoJogo(parcial: Partial<RetratoJogo> = {}): RetratoJogo {
  const r = projetar(criarJogo({ codigo: "K7M4Q", nome: "Natal 2026" }), { tipo: "organizador" });
  if (r.tipo !== "jogo") throw new Error(r.tipo);
  return { ...r, ...parcial };
}

export function jogador(
  id: string,
  nome: string,
  parcial: Partial<JogadorVisivel> = {},
): JogadorVisivel {
  return {
    participacaoId: id,
    nome,
    avatar: { estilo: "fun-emoji", semente: nome },
    presenca: "online",
    vistoPorUltimo: null,
    ...parcial,
  };
}

export function pedido(id: string, nome: string): PedidoVisivel {
  return { participacaoId: id, nome, avatar: { estilo: "fun-emoji", semente: nome } };
}

let versao = 0;

/** Zera o que fica entre um teste e outro; chamar no `beforeEach`. */
export function prepararMesa() {
  WebSocketFalso.instancias = [];
  esquecerMemorias();
  versao = 0;
  trocarSessaoDaPagina(SESSAO);
}

export function desfazerMesa() {
  trocarSessaoDaPagina(null);
}

/** Monta a mesa, abre a conexão e espera o `ola`. */
export async function montarMesa() {
  // a mesa no modo largo (a sidebar ao lado, os avisos na coluna JOGO)
  mesaLarga();
  const raiz = createRootRoute({
    component: () => (
      <PaginaOrganizador codigoAtual="K7M4Q" apiJogos={API_DA_SIDEBAR}>
        <TelaMesa
          codigo="K7M4Q"
          sessao={SESSAO}
          api={apiFalsa()}
          urlServidor="http://localhost:8787"
          WebSocket={WebSocketFalso as unknown as typeof WebSocket}
        />
      </PaginaOrganizador>
    ),
  });
  const history = createMemoryHistory({ initialEntries: ["/mesa/K7M4Q"] });
  render(<RouterProvider router={createRouter({ routeTree: raiz, history })} />);
  await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(1));
  const ws = WebSocketFalso.ultima();
  act(() => ws.abrir());
  await waitFor(() => expect(ws.enviadas).toHaveLength(1));
  return ws;
}

/** Chega um retrato `jogo` com estas partes. */
export function receberRetrato(ws: WebSocketFalso, parcial: Partial<RetratoJogo> = {}) {
  versao += 1;
  const m: MensagemServidor = {
    tipo: "retrato",
    carga: "A",
    versao,
    gravacao: "ok",
    retrato: retratoJogo(parcial),
  };
  act(() => ws.receber(m));
}

export function receberRecusa(ws: WebSocketFalso, recusa: Recusa) {
  act(() => ws.receber({ tipo: "recusa", recusa }));
}

/** Os comandos que a mesa mandou depois do `ola`. */
export function comandos(ws: WebSocketFalso): unknown[] {
  return ws.enviadas.slice(1).map((texto) => JSON.parse(texto) as unknown);
}

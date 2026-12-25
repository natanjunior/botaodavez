import type { Ola } from "@bdv/domain";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, test } from "vitest";
import { WebSocketFalso } from "../teste/WebSocketFalso.ts";
import { useJogo } from "./useJogo.ts";

const OLA: Ola = { tipo: "ola", papel: "jogador", token: "a".repeat(22) };

beforeEach(() => {
  WebSocketFalso.instancias = [];
});

test("expõe o último retrato e a última recusa", async () => {
  const { result, unmount } = renderHook(() =>
    useJogo({
      codigo: "K7M4Q",
      ola: () => OLA,
      urlServidor: "http://localhost:8787",
      WebSocket: WebSocketFalso as unknown as typeof WebSocket,
    }),
  );
  expect(result.current.retrato).toBeNull();
  expect(result.current.estado).toBe("conectando");
  await waitFor(() => expect(WebSocketFalso.instancias).toHaveLength(1));
  const ws = WebSocketFalso.ultima();

  act(() => ws.abrir());
  expect(result.current.estado).toBe("aberta");
  expect(result.current.fechamento).toBeNull();

  const entrar = { tipo: "entrar", codigo: "K7M4Q", nomeJogo: "Festa" } as const;
  const naoExiste = { tipo: "naoExiste" } as const;
  act(() => {
    ws.receber({ tipo: "retrato", carga: "A", versao: 1, gravacao: null, retrato: entrar });
    ws.receber({ tipo: "retrato", carga: "A", versao: 2, gravacao: "ok", retrato: naoExiste });
    ws.receber({ tipo: "recusa", recusa: { codigo: "nomeEmUso" } });
    ws.receber({ tipo: "recusa", recusa: { codigo: "jogoEncerrado" } });
    ws.receber({ tipo: "batida" });
  });
  expect(result.current.retrato).toEqual(naoExiste);
  expect(result.current.ultimaRecusa).toEqual({ codigo: "jogoEncerrado" });

  expect(result.current.enviar({ tipo: "sair" })).toBe(true);
  expect(ws.enviadas.at(-1)).toBe(JSON.stringify({ tipo: "sair" }));

  act(() => ws.fecharDoServidor(4410));
  expect(result.current.estado).toBe("fechada");
  expect(result.current.fechamento).toBe(4410);
  expect(result.current.retrato).toEqual(naoExiste);

  unmount();
});

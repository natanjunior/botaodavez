import type { MensagemServidor, Ola } from "@bdv/domain";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { WebSocketFalso } from "../teste/WebSocketFalso.ts";
import { criarConexao, type EstadoConexao, type MetaMensagem } from "./conexao.ts";

const OLA: Ola = { tipo: "ola", papel: "jogador", token: "a".repeat(22) };

function retrato(carga: string, versao: number): MensagemServidor {
  return { tipo: "retrato", carga, versao, gravacao: null, retrato: { tipo: "naoExiste" } };
}

/**
 * Anda o relógio e deixa o `partysocket` criar o socket: antes de conectar ele espera um
 * `setTimeout`, de 0 ms na primeira tentativa, agendado só no fim do intervalo andado.
 */
async function passar(ms = 0) {
  await vi.advanceTimersByTimeAsync(ms);
  await vi.advanceTimersByTimeAsync(0);
}

function montar(
  log = vi.fn(),
  ola: () => Ola | Promise<Ola> = vi.fn(() => OLA),
  relogio?: () => number,
) {
  const conexao = criarConexao({
    urlServidor: "http://localhost:8787",
    codigo: "K7M4Q",
    ola,
    WebSocket: WebSocketFalso as unknown as typeof WebSocket,
    log,
    ...(relogio === undefined ? {} : { relogio }),
  });
  const recebidas: MensagemServidor[] = [];
  const metas: MetaMensagem[] = [];
  conexao.ouvir((m, meta) => {
    recebidas.push(m);
    metas.push(meta);
  });
  const estados: [EstadoConexao, number | null][] = [];
  conexao.aoMudarEstado((e, c) => estados.push([e, c]));
  return { conexao, ola, log, recebidas, metas, estados };
}

/** Uma mensagem com o `timeStamp` escolhido (o do `WebSocketFalso.receber` é o do jsdom). */
function receberCom(ws: WebSocketFalso, mensagem: unknown, timeStamp: number) {
  const evento = new MessageEvent("message", { data: JSON.stringify(mensagem) });
  Object.defineProperty(evento, "timeStamp", { value: timeStamp });
  ws.dispatchEvent(evento);
}

beforeEach(() => {
  vi.useFakeTimers();
  WebSocketFalso.instancias = [];
});

afterEach(() => {
  vi.useRealTimers();
});

test("conecta em /ws/:codigo com o esquema ws", async () => {
  const { conexao } = montar();
  await passar();
  expect(WebSocketFalso.ultima().url).toBe("ws://localhost:8787/ws/K7M4Q");
  expect(conexao.estado()).toBe("conectando");
  conexao.fechar();
});

test("manda ola a cada abertura", async () => {
  const { conexao, ola } = montar();
  await passar();
  WebSocketFalso.ultima().abrir();
  expect(conexao.estado()).toBe("aberta");
  expect(WebSocketFalso.ultima().enviadas).toEqual([JSON.stringify(OLA)]);

  WebSocketFalso.ultima().fecharDoServidor(1011);
  expect(conexao.estado()).toBe("reconectando");
  await passar(500);
  expect(WebSocketFalso.instancias).toHaveLength(2);
  WebSocketFalso.ultima().abrir();
  expect(WebSocketFalso.ultima().enviadas).toEqual([JSON.stringify(OLA)]);
  expect(ola).toHaveBeenCalledTimes(2);
  conexao.fechar();
});

test("silêncio de 6 s força a reconexão", async () => {
  const { conexao } = montar();
  await passar();
  const primeiro = WebSocketFalso.ultima();
  primeiro.abrir();

  await passar(4000);
  primeiro.receber({ tipo: "batida" });
  await passar(5999);
  expect(WebSocketFalso.instancias).toHaveLength(1);

  await passar(1);
  await passar(1); // o `setTimeout(0)` de dentro de outro timer cai 1 ms depois no relógio falso
  expect(primeiro.readyState).toBe(WebSocketFalso.CLOSED);
  expect(WebSocketFalso.instancias).toHaveLength(2);
  expect(conexao.estado()).toBe("reconectando");
  WebSocketFalso.ultima().abrir();
  expect(conexao.estado()).toBe("aberta");
  conexao.fechar();
});

test("4401 reconecta com a espera normal e manda o ola de novo", async () => {
  const { conexao, ola } = montar();
  await passar();
  WebSocketFalso.ultima().abrir();
  WebSocketFalso.ultima().receber({ tipo: "erro", erro: "naoAutenticado" });
  WebSocketFalso.ultima().fecharDoServidor(4401);
  expect(conexao.estado()).toBe("reconectando");
  await passar(500);
  expect(WebSocketFalso.instancias).toHaveLength(2);
  WebSocketFalso.ultima().abrir();
  expect(ola).toHaveBeenCalledTimes(2);
  conexao.fechar();
});

test("ola assíncrono é mandado quando resolve", async () => {
  let resolver: (ola: Ola) => void = () => {};
  const ola = vi.fn(() => new Promise<Ola>((r) => (resolver = r)));
  const { conexao } = montar(vi.fn(), ola);
  await passar();
  const ws = WebSocketFalso.ultima();
  ws.abrir();
  expect(ws.enviadas).toEqual([]);
  resolver(OLA);
  await passar();
  expect(ws.enviadas).toEqual([JSON.stringify(OLA)]);
  conexao.fechar();
});

test("ola assíncrono de um socket que já fechou é descartado", async () => {
  const resolvers: ((ola: Ola) => void)[] = [];
  const ola = vi.fn(() => new Promise<Ola>((r) => resolvers.push(r)));
  const { conexao } = montar(vi.fn(), ola);
  await passar();
  const primeiro = WebSocketFalso.ultima();
  primeiro.abrir();
  primeiro.fecharDoServidor(1011);
  await passar(500);
  const segundo = WebSocketFalso.ultima();
  segundo.abrir();
  // o do primeiro resolve depois: não vai para o segundo
  resolvers[0]?.(OLA);
  await passar();
  expect(segundo.enviadas).toEqual([]);
  resolvers[1]?.({ ...OLA, token: "b".repeat(22) });
  await passar();
  expect(segundo.enviadas).toEqual([JSON.stringify({ ...OLA, token: "b".repeat(22) })]);
  conexao.fechar();
});

test("ola assíncrono que falha reconecta", async () => {
  const log = vi.fn();
  const ola = vi
    .fn<() => Promise<Ola>>()
    .mockRejectedValueOnce(new Error("sem sessão"))
    .mockResolvedValue(OLA);
  const { conexao } = montar(log, ola);
  await passar();
  WebSocketFalso.ultima().abrir();
  await passar();
  expect(log).toHaveBeenCalled();
  await passar(500);
  expect(WebSocketFalso.instancias).toHaveLength(2);
  WebSocketFalso.ultima().abrir();
  await passar();
  expect(WebSocketFalso.ultima().enviadas).toEqual([JSON.stringify(OLA)]);
  conexao.fechar();
});

test.each([4404, 4410, 4400])("%i não reconecta e o estado vira fechada", async (codigo) => {
  const { conexao, estados } = montar();
  await passar();
  WebSocketFalso.ultima().abrir();
  WebSocketFalso.ultima().fecharDoServidor(codigo);
  expect(conexao.estado()).toBe("fechada");
  expect(estados.at(-1)).toEqual(["fechada", codigo]);

  await passar(120_000);
  expect(WebSocketFalso.instancias).toHaveLength(1);
});

test("4429 espera antes de reconectar", async () => {
  const { conexao, estados } = montar();
  await passar();
  WebSocketFalso.ultima().abrir();
  WebSocketFalso.ultima().receber({ tipo: "erro", erro: "limite", esperarMs: 10_000 });
  WebSocketFalso.ultima().fecharDoServidor(4429);
  expect(conexao.estado()).toBe("reconectando");
  expect(estados.at(-1)).toEqual(["reconectando", 4429]);

  await passar(9999);
  expect(WebSocketFalso.instancias).toHaveLength(1);
  await passar(1);
  await passar(1); // o `setTimeout(0)` de dentro de outro timer cai 1 ms depois no relógio falso
  expect(WebSocketFalso.instancias).toHaveLength(2);
  WebSocketFalso.ultima().abrir();
  expect(conexao.estado()).toBe("aberta");

  // Sem o erro antes, espera o padrão de 60 s.
  WebSocketFalso.ultima().fecharDoServidor(4429);
  await passar(59_999);
  expect(WebSocketFalso.instancias).toHaveLength(2);
  await passar(1);
  await passar(1);
  expect(WebSocketFalso.instancias).toHaveLength(3);
  conexao.fechar();
});

test("esperarMs de um limite antigo não vale para um 4429 de outra conexão", async () => {
  const { conexao } = montar();
  await passar();
  // limite de comandos (sem fechar), e o socket cai por outro motivo
  WebSocketFalso.ultima().abrir();
  WebSocketFalso.ultima().receber({ tipo: "erro", erro: "limite", esperarMs: 1000 });
  WebSocketFalso.ultima().fecharDoServidor(1011);
  await passar(500);
  expect(WebSocketFalso.instancias).toHaveLength(2);
  // a conexão nova abre e leva um 4429 sem esperarMs: espera o padrão de 60 s, não 1 s
  WebSocketFalso.ultima().abrir();
  WebSocketFalso.ultima().fecharDoServidor(4429);
  await passar(1000);
  await passar(1);
  expect(WebSocketFalso.instancias).toHaveLength(2);
  await passar(59_000);
  await passar(1);
  expect(WebSocketFalso.instancias).toHaveLength(3);
  conexao.fechar();
});

test("fechar durante a espera do 4429 cancela a reconexão", async () => {
  const { conexao } = montar();
  await passar();
  WebSocketFalso.ultima().abrir();
  WebSocketFalso.ultima().fecharDoServidor(4429);
  conexao.fechar();
  expect(conexao.estado()).toBe("fechada");
  await passar(120_000);
  expect(WebSocketFalso.instancias).toHaveLength(1);
});

test("mensagem inválida é ignorada e registrada", async () => {
  const { conexao, log, recebidas } = montar();
  await passar();
  WebSocketFalso.ultima().abrir();
  WebSocketFalso.ultima().receber("isto não é json");
  WebSocketFalso.ultima().receber({ tipo: "erro", erro: "outro" });
  WebSocketFalso.ultima().receber({ tipo: "desconhecido" });
  expect(recebidas).toEqual([]);
  expect(log).toHaveBeenCalledTimes(3);

  WebSocketFalso.ultima().receber({ tipo: "batida" });
  expect(recebidas).toEqual([{ tipo: "batida" }]);
  conexao.fechar();
});

test("retrato velho da mesma carga é descartado; carga nova zera", async () => {
  const { conexao, recebidas } = montar();
  await passar();
  const ws = WebSocketFalso.ultima();
  ws.abrir();
  ws.receber(retrato("A", 2));
  ws.receber(retrato("A", 2));
  ws.receber(retrato("A", 1));
  ws.receber(retrato("A", 3));
  ws.receber(retrato("B", 1));
  ws.receber(retrato("A", 1));
  expect(recebidas).toEqual([retrato("A", 2), retrato("A", 3), retrato("B", 1), retrato("A", 1)]);

  // Conexão nova também zera a comparação.
  ws.fecharDoServidor(1011);
  await passar(500);
  WebSocketFalso.ultima().abrir();
  WebSocketFalso.ultima().receber(retrato("A", 1));
  expect(recebidas.at(-1)).toEqual(retrato("A", 1));
  expect(recebidas).toHaveLength(5);
  conexao.fechar();
});

test("enviar devolve false fechada", async () => {
  const { conexao } = montar();
  await passar();
  expect(conexao.enviar({ tipo: "sair" })).toBe(false);

  const ws = WebSocketFalso.ultima();
  ws.abrir();
  expect(conexao.enviar({ tipo: "sair" })).toBe(true);
  expect(ws.enviadas.at(-1)).toBe(JSON.stringify({ tipo: "sair" }));

  conexao.fechar();
  expect(conexao.estado()).toBe("fechada");
  expect(conexao.enviar({ tipo: "sair" })).toBe(false);
  expect(ws.enviadas).toHaveLength(2);

  // Nada ficou guardado para sair numa conexão nova.
  await passar(120_000);
  expect(WebSocketFalso.instancias).toHaveLength(1);
});

test("suspender fecha e não reconecta sozinho", async () => {
  const { conexao, estados } = montar();
  await passar();
  const ws = WebSocketFalso.ultima();
  ws.abrir();
  conexao.suspender();
  expect(ws.readyState).toBe(WebSocketFalso.CLOSED);
  expect(conexao.estado()).toBe("reconectando");
  expect(estados.at(-1)).toEqual(["reconectando", null]);
  expect(conexao.enviar({ tipo: "sair" })).toBe(false);
  await passar(60_000);
  expect(WebSocketFalso.instancias).toHaveLength(1);
  expect(conexao.estado()).toBe("reconectando");
  conexao.fechar();
});

test("retomar reconecta na hora", async () => {
  const { conexao } = montar();
  await passar();
  WebSocketFalso.ultima().abrir();
  conexao.suspender();
  await passar(30_000);
  expect(WebSocketFalso.instancias).toHaveLength(1);
  conexao.retomar();
  await passar();
  expect(WebSocketFalso.instancias).toHaveLength(2);
  WebSocketFalso.ultima().abrir();
  expect(conexao.estado()).toBe("aberta");
  expect(WebSocketFalso.ultima().enviadas).toEqual([JSON.stringify(OLA)]);
  conexao.fechar();
});

test("retomar durante a espera de 4429 espera o fim dela", async () => {
  const { conexao } = montar();
  await passar();
  WebSocketFalso.ultima().abrir();
  WebSocketFalso.ultima().receber({ tipo: "erro", erro: "limite", esperarMs: 5000 });
  WebSocketFalso.ultima().fecharDoServidor(4429);
  conexao.suspender();
  await passar(1000);
  conexao.retomar();
  await passar(3999);
  expect(WebSocketFalso.instancias).toHaveLength(1);
  await passar(1);
  await passar(1); // o `setTimeout(0)` de dentro de outro timer cai 1 ms depois no relógio falso
  expect(WebSocketFalso.instancias).toHaveLength(2);
  WebSocketFalso.ultima().abrir();
  expect(conexao.estado()).toBe("aberta");
  conexao.fechar();
});

test("retomar com a conexão fechada sem volta não faz nada", async () => {
  const { conexao } = montar();
  await passar();
  WebSocketFalso.ultima().abrir();
  WebSocketFalso.ultima().fecharDoServidor(4404);
  conexao.suspender();
  conexao.retomar();
  await passar(60_000);
  expect(WebSocketFalso.instancias).toHaveLength(1);
  expect(conexao.estado()).toBe("fechada");
});

test("retomar com a conexão conectando não faz nada", async () => {
  const { conexao, estados } = montar();
  await passar();
  const ws = WebSocketFalso.ultima();
  conexao.retomar();
  conexao.retomar();
  await passar();
  expect(WebSocketFalso.instancias).toHaveLength(1);
  expect(ws.readyState).toBe(WebSocketFalso.CONNECTING);
  expect(ws.fechadoCom).toBeUndefined();
  ws.abrir();
  expect(conexao.estado()).toBe("aberta");
  expect(estados.map(([e]) => e)).not.toContain("reconectando");
  conexao.fechar();
});

test("retomar sem suspender, em reconectando sem tentativa em curso, reconecta", async () => {
  // O caso do `online`: depois de um 4429 o `partysocket` não tenta nada sozinho. Com o timer da
  // espera atrasado (aba em segundo plano), a espera já acabou no relógio e o retomar não a espera.
  const { conexao } = montar();
  await passar();
  WebSocketFalso.ultima().abrir();
  WebSocketFalso.ultima().receber({ tipo: "erro", erro: "limite", esperarMs: 5000 });
  WebSocketFalso.ultima().fecharDoServidor(4429);
  expect(conexao.estado()).toBe("reconectando");
  vi.setSystemTime(Date.now() + 6000);
  conexao.retomar();
  await passar();
  expect(WebSocketFalso.instancias).toHaveLength(2);
  const nova = WebSocketFalso.ultima();
  nova.abrir();
  // o timer velho da espera (5 s, no relógio dos timers) não derruba a conexão nova
  await passar(5000);
  expect(WebSocketFalso.instancias).toHaveLength(2);
  expect(nova.readyState).toBe(WebSocketFalso.OPEN);
  expect(conexao.estado()).toBe("aberta");
  conexao.fechar();
});

test("o retrato vem com a chegada e o número da conexão", async () => {
  let agora = 100;
  const { conexao, metas } = montar(
    vi.fn(),
    vi.fn(() => OLA),
    () => agora,
  );
  await passar();
  WebSocketFalso.ultima().abrir();
  receberCom(WebSocketFalso.ultima(), retrato("A", 1), 40);
  WebSocketFalso.ultima().fecharDoServidor(1011);
  await passar(500);
  WebSocketFalso.ultima().abrir();
  agora = 900;
  receberCom(WebSocketFalso.ultima(), retrato("A", 1), 0);
  const n = metas[0]?.conexao ?? 0;
  expect(n).toBeGreaterThan(0);
  expect(metas).toEqual([
    { chegada: 40, conexao: n },
    { chegada: 900, conexao: n + 1 },
  ]);
  conexao.fechar();
});

test("carimbo fora da base do relógio é trocado pelo relógio", async () => {
  const { conexao, metas } = montar(
    vi.fn(),
    vi.fn(() => OLA),
    () => 250,
  );
  await passar();
  WebSocketFalso.ultima().abrir();
  receberCom(WebSocketFalso.ultima(), retrato("A", 1), 1_700_000_000_000);
  expect(metas).toEqual([{ chegada: 250, conexao: expect.any(Number) }]);
  conexao.fechar();
});

test("com ola assíncrono pendente, enviar devolve false", async () => {
  let resolver: (ola: Ola) => void = () => {};
  const ola = vi.fn(() => new Promise<Ola>((r) => (resolver = r)));
  const { conexao } = montar(vi.fn(), ola);
  await passar();
  const ws = WebSocketFalso.ultima();
  ws.abrir();
  expect(ws.readyState).toBe(WebSocketFalso.OPEN);
  expect(conexao.enviar({ tipo: "sair" })).toBe(false);
  expect(ws.enviadas).toEqual([]);
  resolver(OLA);
  await passar();
  expect(ws.enviadas).toEqual([JSON.stringify(OLA)]);
  expect(conexao.enviar({ tipo: "sair" })).toBe(true);
  expect(ws.enviadas).toEqual([JSON.stringify(OLA), JSON.stringify({ tipo: "sair" })]);
  conexao.fechar();
});

test("ola que falha com a conexão suspensa não reconecta", async () => {
  let rejeitar: (e: Error) => void = () => {};
  const ola = vi.fn(() => new Promise<Ola>((_, r) => (rejeitar = r)));
  const { conexao } = montar(vi.fn(), ola);
  await passar();
  WebSocketFalso.ultima().abrir();
  conexao.suspender();
  rejeitar(new Error("sem sessão"));
  await passar(60_000);
  expect(WebSocketFalso.instancias).toHaveLength(1);
  expect(conexao.estado()).toBe("reconectando");
  conexao.fechar();
});

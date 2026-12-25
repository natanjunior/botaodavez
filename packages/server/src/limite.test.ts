import { describe, expect, it } from "vitest";
import { relogioFalso } from "./cerebro/falsos.ts";
import { BaldeFichas, criarLimites, ipDe, LIMITES_PADRAO } from "./limite.ts";

/** Chama `n` vezes e conta quantas passaram. */
const passam = (n: number, tirar: () => boolean): number =>
  Array.from({ length: n }, tirar).filter(Boolean).length;

describe("BaldeFichas", () => {
  it("balde recusa depois da rajada e repõe com o tempo", () => {
    const relogio = relogioFalso();
    const balde = new BaldeFichas(3, 60, relogio.agora);
    expect(passam(4, () => balde.tirar())).toBe(3);
    relogio.avancar(999);
    expect(balde.tirar()).toBe(false);
    relogio.avancar(1);
    expect(balde.tirar()).toBe(true);
    expect(balde.tirar()).toBe(false);
    relogio.avancar(60_000);
    expect(passam(10, () => balde.tirar())).toBe(3);
  });

  it("frações de reposição se somam sem erro de arredondamento", () => {
    const relogio = relogioFalso();
    const balde = new BaldeFichas(1, 10, relogio.agora);
    expect(balde.tirar()).toBe(true);
    for (let i = 0; i < 59; i += 1) {
      relogio.avancar(100);
      expect(balde.tirar()).toBe(false);
    }
    relogio.avancar(100);
    expect(balde.tirar()).toBe(true);
  });
});

describe("criarLimites", () => {
  it("os valores padrão são os do plano", () => {
    expect(LIMITES_PADRAO).toEqual({
      porSocket: { capacidade: 40, porMinuto: 1200 },
      naoExiste: { capacidade: 20, porMinuto: 10 },
      pedirEntrada: { capacidade: 40, porMinuto: 10 },
      http: { capacidade: 120, porMinuto: 120 },
    });
  });

  it("naoExiste por IP: rajada de 20 e 10 por minuto", () => {
    const relogio = relogioFalso();
    const limites = criarLimites(relogio.agora);
    expect(passam(21, () => limites.naoExiste("a"))).toBe(20);
    expect(limites.naoExiste("b")).toBe(true);
    relogio.avancar(60_000);
    expect(passam(11, () => limites.naoExiste("a"))).toBe(10);
  });

  it("pedirEntrada conta por IP e código", () => {
    const limites = criarLimites(relogioFalso().agora);
    expect(passam(40, () => limites.pedirEntrada("a", "K7M4Q"))).toBe(40);
    expect(limites.pedirEntrada("a", "K7M4Q")).toBe(false);
    expect(limites.pedirEntrada("a", "OUTRO")).toBe(true);
    expect(limites.pedirEntrada("b", "K7M4Q")).toBe(true);
  });

  it("http por IP: rajada de 120, sem gastar as fichas de naoExiste", () => {
    const limites = criarLimites(relogioFalso().agora);
    expect(passam(121, () => limites.http("a"))).toBe(120);
    expect(limites.naoExiste("a")).toBe(true);
  });

  it("porSocket dá um balde novo a cada chamada: rajada de 40 e 20 por segundo", () => {
    const relogio = relogioFalso();
    const limites = criarLimites(relogio.agora);
    const um = limites.porSocket();
    expect(passam(41, () => um.tirar())).toBe(40);
    expect(limites.porSocket().tirar()).toBe(true);
    relogio.avancar(1000);
    expect(passam(21, () => um.tirar())).toBe(20);
  });

  it("esperaMs diz quanto falta para a próxima ficha da chave", () => {
    const relogio = relogioFalso();
    const limites = criarLimites(relogio.agora);
    expect(limites.esperaMs("naoExiste:a")).toBe(0);
    passam(20, () => limites.naoExiste("a"));
    expect(limites.esperaMs("naoExiste:a")).toBe(6000);
    relogio.avancar(2500);
    expect(limites.esperaMs("naoExiste:a")).toBe(3500);
    relogio.avancar(3500);
    expect(limites.esperaMs("naoExiste:a")).toBe(0);
    passam(40, () => limites.pedirEntrada("a", "K7M4Q"));
    expect(limites.esperaMs("pedirEntrada:a:K7M4Q")).toBe(6000);
  });

  it("chaves somem depois de 10 min", () => {
    const relogio = relogioFalso();
    // sem reposição: a chave só volta a ter ficha se sair do mapa
    const semReposicao = { capacidade: 1, porMinuto: 0 };
    const limites = criarLimites(relogio.agora, { ...LIMITES_PADRAO, naoExiste: semReposicao });
    expect(limites.naoExiste("parada")).toBe(true);
    expect(limites.naoExiste("usada")).toBe(true);
    relogio.avancar(10 * 60_000 - 1);
    expect(limites.naoExiste("usada")).toBe(false);
    relogio.avancar(1);
    expect(limites.naoExiste("parada")).toBe(true);
    // o uso renova o prazo
    expect(limites.naoExiste("usada")).toBe(false);
  });
});

describe("ipDe", () => {
  const XFF = "x-forwarded-for";

  it("ipDe usa o último valor do X-Forwarded-For", () => {
    const cabecalhos = { [XFF]: "1.1.1.1, 9.9.9.9" };
    expect(ipDe(cabecalhos, "10.0.0.1", XFF, 1)).toBe("9.9.9.9");
    expect(ipDe(cabecalhos, "10.0.0.1", XFF, 2)).toBe("1.1.1.1");
    expect(ipDe({}, "10.0.0.1", XFF, 1)).toBe("10.0.0.1");
  });

  it("aceita Headers, lista de valores e nome do cabeçalho com maiúsculas", () => {
    const headers = new Headers({ [XFF]: "1.1.1.1, 9.9.9.9" });
    expect(ipDe(headers, "10.0.0.1", "X-Forwarded-For", 1)).toBe("9.9.9.9");
    expect(ipDe({ [XFF]: ["1.1.1.1", "9.9.9.9"] }, "10.0.0.1", "X-Forwarded-For", 1)).toBe(
      "9.9.9.9",
    );
  });

  it("sem configuração, lista curta ou valor vazio, vale o remoto", () => {
    const cabecalhos = { [XFF]: "1.1.1.1" };
    expect(ipDe(cabecalhos, "10.0.0.1", null, 1)).toBe("10.0.0.1");
    expect(ipDe(cabecalhos, "10.0.0.1", XFF, 2)).toBe("10.0.0.1");
    expect(ipDe(cabecalhos, "10.0.0.1", XFF, 0)).toBe("10.0.0.1");
    expect(ipDe({ [XFF]: "1.1.1.1, " }, "10.0.0.1", XFF, 1)).toBe("10.0.0.1");
    expect(ipDe({}, undefined, null, 1)).toBe("desconhecido");
  });
});

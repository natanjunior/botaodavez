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

describe("BaldeFichas.devolver", () => {
  it("devolve a ficha tirada, sem passar da capacidade", () => {
    const relogio = relogioFalso();
    const balde = new BaldeFichas(2, 60, relogio.agora);
    expect(passam(2, () => balde.tirar())).toBe(2);
    balde.devolver();
    expect(balde.tirar()).toBe(true);
    expect(balde.tirar()).toBe(false);
    // cheio: devolver não cria ficha a mais
    relogio.avancar(60_000);
    balde.devolver();
    balde.devolver();
    expect(passam(5, () => balde.tirar())).toBe(2);
  });

  it("a reposição de antes do devolver é contada", () => {
    const relogio = relogioFalso();
    const balde = new BaldeFichas(1, 60, relogio.agora);
    expect(balde.tirar()).toBe(true);
    relogio.avancar(500); // meia ficha reposta
    balde.devolver(); // e uma devolvida: o teto corta
    expect(balde.tirar()).toBe(true);
    expect(balde.tirar()).toBe(false);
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

  it("devolver repõe a ficha da chave, e chave desconhecida é ignorada", () => {
    const limites = criarLimites(relogioFalso().agora);
    expect(passam(20, () => limites.naoExiste("a"))).toBe(20);
    expect(limites.naoExiste("a")).toBe(false);
    limites.devolver("naoExiste:a");
    expect(limites.esperaMs("naoExiste:a")).toBe(0);
    expect(limites.naoExiste("a")).toBe(true);
    expect(limites.naoExiste("a")).toBe(false);
    limites.devolver("naoExiste:nunca-visto");
    expect(limites.esperaMs("naoExiste:nunca-visto")).toBe(0);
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

  it("IPv4 mapeado em IPv6 é a mesma chave do IPv4", () => {
    for (const mapeado of ["::ffff:1.2.3.4", "::FFFF:1.2.3.4", "::ffff:102:304"]) {
      expect(ipDe({}, mapeado, null, 1)).toBe("1.2.3.4");
      expect(ipDe({ [XFF]: mapeado }, "10.0.0.1", XFF, 1)).toBe("1.2.3.4");
    }
    expect(ipDe({}, "1.2.3.4", null, 1)).toBe("1.2.3.4");
  });

  it("IPv6 vale pelo prefixo /64", () => {
    const de = (ip: string) => ipDe({}, ip, null, 1);
    expect(de("2001:db8:1:2::1")).toBe("2001:db8:1:2::/64");
    expect(de("2001:0DB8:0001:0002:ffff:ffff:ffff:ffff")).toBe("2001:db8:1:2::/64");
    expect(de("2001:db8:1:3::1")).toBe("2001:db8:1:3::/64");
    expect(de("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(de("::1")).toBe("0:0:0:0::/64");
    expect(de("fe80::1%eth0")).toBe("fe80:0:0:0::/64");
    expect(de("64:ff9b::1.2.3.4")).toBe("64:ff9b:0:0::/64");
  });

  it("tira a porta e os colchetes do valor do cabeçalho", () => {
    const de = (valor: string) => ipDe({ [XFF]: valor }, "10.0.0.1", XFF, 1);
    expect(de("1.2.3.4:5678")).toBe("1.2.3.4");
    expect(de("[2001:db8:1:2::1]:443")).toBe("2001:db8:1:2::/64");
    expect(de("[2001:db8:1:2::1]")).toBe("2001:db8:1:2::/64");
  });

  it("lixo no cabeçalho cai no endereço do socket, normalizado", () => {
    for (const lixo of ["lixo", "1.2.3.4:porta", "999.1.1.1", "[1.2.3.4]:80", "lixo:80"]) {
      expect(ipDe({ [XFF]: lixo }, "::ffff:10.0.0.1", XFF, 1)).toBe("10.0.0.1");
    }
    expect(ipDe({ [XFF]: "lixo" }, "tambem-lixo", XFF, 1)).toBe("desconhecido");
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

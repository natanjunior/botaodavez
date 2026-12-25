import { expect, test } from "vitest";
import { jwtDoOrganizador, olaDoJogador } from "./ola.ts";

test("ola do jogador sem jwt é síncrono e lê o token a cada chamada", () => {
  let token = "a".repeat(22);
  const ola = olaDoJogador({ token: () => token });
  expect(ola()).toEqual({ tipo: "ola", papel: "jogador", token: "a".repeat(22) });
  token = "b".repeat(22);
  const segundo = ola();
  expect(segundo).not.toBeInstanceOf(Promise);
  expect(segundo).toEqual({ tipo: "ola", papel: "jogador", token: "b".repeat(22) });
});

test("ola com jwt assíncrono leva o jwt", async () => {
  const ola = olaDoJogador({ token: () => "a".repeat(22), jwt: () => Promise.resolve("x.y.z") });
  const pronto = ola();
  expect(pronto).toBeInstanceOf(Promise);
  expect(await pronto).toEqual({
    tipo: "ola",
    papel: "jogador",
    token: "a".repeat(22),
    jwt: "x.y.z",
  });

  const semJwt = olaDoJogador({ token: () => "a".repeat(22), jwt: () => Promise.resolve(null) });
  expect(await semJwt()).toEqual({ tipo: "ola", papel: "jogador", token: "a".repeat(22) });
  const sincrono = olaDoJogador({ token: () => "a".repeat(22), jwt: () => "j.w.t" });
  expect(sincrono()).toEqual({
    tipo: "ola",
    papel: "jogador",
    token: "a".repeat(22),
    jwt: "j.w.t",
  });
});

test("jwtDoOrganizador devolve null na E4", () => {
  expect(jwtDoOrganizador()).toBeNull();
});

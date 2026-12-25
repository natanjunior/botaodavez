import { expect, test } from "vitest";
import { ehIndisponivel } from "./postgres.ts";

const comCodigo = (code: string) => Object.assign(new Error("x"), { code });

test("ehIndisponivel: conexão e falhas transitórias repetem, o resto não", () => {
  for (const code of [
    "CONNECTION_CLOSED",
    "ECONNREFUSED",
    "08006",
    "57P01",
    "53300",
    // transitórias: serialização, deadlock e consulta cancelada
    "40001",
    "40P01",
    "57014",
  ])
    expect(ehIndisponivel(comCodigo(code)), code).toBe(true);
  for (const code of ["23505", "23503", "22P02", "42P01"])
    expect(ehIndisponivel(comCodigo(code)), code).toBe(false);
  expect(ehIndisponivel(new AggregateError([comCodigo("ECONNREFUSED")]))).toBe(true);
  expect(ehIndisponivel(new Error("x", { cause: comCodigo("40P01") }))).toBe(true);
  expect(ehIndisponivel(null)).toBe(false);
  expect(ehIndisponivel("ECONNREFUSED")).toBe(false);
});

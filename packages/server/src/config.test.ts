import { expect, test } from "vitest";
import { lerConfig } from "./config.ts";

const MINIMO = {
  URL_BANCO: "postgres://localhost/bdv",
  URL_SUPABASE: "http://127.0.0.1:54321",
  ORIGENS: "http://localhost:5173",
  URL_WEB: "http://localhost:5173",
};

test("lerConfig lê tudo", () => {
  const config = lerConfig({
    ...MINIMO,
    PORTA: "9000",
    URL_SUPABASE: "http://127.0.0.1:54321/",
    CABECALHO_IP: "fly-client-ip",
    SALTOS_PROXY: "2",
    PREPARAR_CONSULTAS: "false",
  });
  expect(config).toEqual({
    porta: 9000,
    urlBanco: "postgres://localhost/bdv",
    urlSupabase: "http://127.0.0.1:54321",
    origens: ["http://localhost:5173"],
    cabecalhoIp: "fly-client-ip",
    saltosProxy: 2,
    urlWeb: "http://localhost:5173",
    prepararConsultas: false,
  });
});

test("lerConfig usa 8787 sem PORTA", () => {
  const padrao = { porta: 8787, cabecalhoIp: null, saltosProxy: 1, prepararConsultas: true };
  expect(lerConfig(MINIMO)).toMatchObject(padrao);
  // variável vazia, como no .env.example, conta como ausente
  const vazias = { PORTA: "", CABECALHO_IP: "", SALTOS_PROXY: "", PREPARAR_CONSULTAS: "" };
  expect(lerConfig({ ...MINIMO, ...vazias })).toMatchObject(padrao);
});

test("lerConfig lista as variáveis que faltam", () => {
  const ler = () => lerConfig({ ORIGENS: MINIMO.ORIGENS, URL_WEB: MINIMO.URL_WEB });
  expect(ler).toThrow(/URL_BANCO.*URL_SUPABASE/);
});

test("lerConfig separa ORIGENS e tira espaços", () => {
  const config = lerConfig({ ...MINIMO, ORIGENS: " http://a.com , http://b.com,, " });
  expect(config.origens).toEqual(["http://a.com", "http://b.com"]);
});

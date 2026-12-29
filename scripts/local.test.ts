import assert from "node:assert/strict";
import type { NetworkInterfaceInfo } from "node:os";
import { test } from "node:test";
import {
  ambienteSemVite,
  CABECALHO_GERADO,
  escolherIp,
  foiGerado,
  lerStatus,
  linhaSemSegredo,
  mesmoProcesso,
  montarEnvServidor,
  montarEnvWeb,
  nomesDasVariaveis,
  portaLivrePelosCodigos,
  regraDoFirewall,
  resultadoCriarConta,
  type StatusSupabase,
  senhaDaConta,
} from "./local.ts";

// valores falsos, no formato do `supabase status -o env` de hoje
const ANON = "eyJhbGciOiJFUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiJ9.falsoanon";
const SERVICO = "eyJhbGciOiJFUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.falsoservico";
const BANCO = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const API = "http://127.0.0.1:54321";

const STATUS: StatusSupabase = {
  API_URL: API,
  DB_URL: BANCO,
  ANON_KEY: ANON,
  SERVICE_ROLE_KEY: SERVICO,
};

const SAIDA_STATUS = [
  `ANON_KEY="${ANON}"`,
  `API_URL="${API}"`,
  `DB_URL="${BANCO}"`,
  'GRAPHQL_URL="http://127.0.0.1:54321/graphql/v1"',
  `SERVICE_ROLE_KEY="${SERVICO}"`,
  "",
].join("\n");

function rede(address: string, internal = false): NetworkInterfaceInfo {
  return {
    address,
    netmask: "255.255.255.0",
    family: "IPv4",
    mac: "00:00:00:00:00:00",
    internal,
    cidr: `${address}/24`,
  };
}

test("lerStatus lê as quatro chaves e devolve null se faltar uma", () => {
  assert.deepEqual(lerStatus(SAIDA_STATUS), STATUS);
  assert.deepEqual(lerStatus(SAIDA_STATUS.replaceAll("\n", "\r\n")), STATUS);
  const semServico = SAIDA_STATUS.split("\n")
    .filter((l) => !l.startsWith("SERVICE_ROLE_KEY"))
    .join("\n");
  assert.equal(lerStatus(semServico), null);
  assert.equal(lerStatus(""), null);
});

test("escolherIp pega o 192.168 do Wi-Fi e pula vEthernet, WSL, Docker e o interno", () => {
  const redes = {
    "vEthernet (WSL)": [rede("172.20.48.1")],
    "vEthernet (Default Switch)": [rede("172.30.0.1")],
    "Docker Desktop": [rede("10.0.75.1")],
    Loopback: [rede("127.0.0.1", true)],
    "Wi-Fi": [rede("192.168.0.12")],
  };
  assert.equal(escolherIp(redes), "192.168.0.12");
});

test("escolherIp respeita o BDV_IP e devolve null sem IPv4 privado", () => {
  const redes = { "Wi-Fi": [rede("192.168.0.12")] };
  assert.equal(escolherIp(redes, "10.1.2.3"), "10.1.2.3");
  assert.equal(escolherIp(redes, ""), "192.168.0.12");
  assert.equal(escolherIp({ Ethernet: [rede("200.10.20.30")] }), null);
  assert.equal(escolherIp({ Ethernet: [rede("172.32.0.1")] }), null);
  assert.equal(escolherIp({ Loopback: [rede("127.0.0.1", true)] }), null);
  assert.equal(escolherIp({ Ethernet: [rede("172.16.5.4")] }), "172.16.5.4");
});

test("montarEnvServidor põe o IP nas ORIGENS e no URL_WEB, e localhost sem IP", () => {
  const comIp = montarEnvServidor(STATUS, "192.168.0.12").split("\n");
  assert.ok(comIp.includes("PORTA=8787"));
  assert.ok(comIp.includes(`URL_BANCO=${BANCO}`));
  assert.ok(comIp.includes(`URL_SUPABASE=${API}`));
  assert.ok(
    comIp.includes("ORIGENS=http://localhost:5173,http://127.0.0.1:5173,http://192.168.0.12:5173"),
  );
  assert.ok(comIp.includes("URL_WEB=http://192.168.0.12:5173"));

  const semIp = montarEnvServidor(STATUS, null).split("\n");
  assert.ok(semIp.includes("ORIGENS=http://localhost:5173,http://127.0.0.1:5173"));
  assert.ok(semIp.includes("URL_WEB=http://localhost:5173"));
});

test("montarEnvWeb deixa VITE_URL_SERVIDOR e VITE_URL_SUPABASE vazios", () => {
  const linhas = montarEnvWeb(STATUS).split("\n");
  assert.ok(linhas.includes("VITE_URL_SERVIDOR="));
  assert.ok(linhas.includes("VITE_URL_SUPABASE="));
  assert.ok(linhas.includes(`VITE_CHAVE_PUBLICA_SUPABASE=${ANON}`));
  assert.ok(!montarEnvWeb(STATUS).includes(SERVICO));
});

test("os dois arquivos começam pelo cabeçalho e foiGerado reconhece", () => {
  const servidor = montarEnvServidor(STATUS, "192.168.0.12");
  const web = montarEnvWeb(STATUS);
  assert.ok(servidor.startsWith(`${CABECALHO_GERADO}\n`));
  assert.ok(web.startsWith(`${CABECALHO_GERADO}\n`));
  assert.equal(foiGerado(servidor), true);
  assert.equal(foiGerado(web), true);
  assert.equal(foiGerado(servidor.replaceAll("\n", "\r\n")), true);
});

test("arquivo escrito à mão não é gerado", () => {
  assert.equal(foiGerado("PORTA=8787\nURL_BANCO=x\n"), false);
  assert.equal(foiGerado(`PORTA=8787\n${CABECALHO_GERADO}\n`), false);
  assert.equal(foiGerado(""), false);
});

test("nomesDasVariaveis nunca devolve um valor", () => {
  const nomes = nomesDasVariaveis(montarEnvServidor(STATUS, "192.168.0.12"));
  assert.deepEqual(nomes, ["PORTA", "URL_BANCO", "URL_SUPABASE", "ORIGENS", "URL_WEB"]);
  const web = nomesDasVariaveis(montarEnvWeb(STATUS));
  assert.deepEqual(web, ["VITE_URL_SERVIDOR", "VITE_URL_SUPABASE", "VITE_CHAVE_PUBLICA_SUPABASE"]);
  const tudo = [...nomes, ...web].join("\n");
  assert.ok(!tudo.includes(ANON));
  assert.ok(!tudo.includes(SERVICO));
  assert.ok(!tudo.includes(BANCO));
});

test("regraDoFirewall: código 0 com o nome é presente; código 1 é ausente", () => {
  const ingles = [
    "",
    "Rule Name:                            Botao da Vez 5173",
    "----------------------------------------------------------------------",
    "Enabled:                              Yes",
    "Direction:                            In",
    "LocalPort:                            5173",
    "Action:                               Allow",
    "Ok.",
  ].join("\r\n");
  const portugues = [
    "",
    "Nome da Regra:                        Botao da Vez 5173",
    "----------------------------------------------------------------------",
    "Habilitado:                           Sim",
    "Direção:                              Entrada",
    "Ok.",
  ].join("\r\n");
  assert.equal(regraDoFirewall(0, ingles), "presente");
  assert.equal(regraDoFirewall(0, portugues), "presente");
  assert.equal(regraDoFirewall(1, "No rules match the specified criteria."), "ausente");
  assert.equal(
    regraDoFirewall(1, "Nenhuma regra corresponde aos critérios especificados."),
    "ausente",
  );
  assert.equal(regraDoFirewall(0, "Ok."), "ausente");
});

test("422 email_exists é conta que já existe; 201 é criada; 500 é erro", () => {
  assert.equal(resultadoCriarConta(201, { id: "x" }), "criada");
  assert.equal(resultadoCriarConta(200, { id: "x" }), "criada");
  assert.equal(
    resultadoCriarConta(422, { code: 422, error_code: "email_exists", msg: "already" }),
    "existe",
  );
  assert.equal(resultadoCriarConta(422, { code: "email_exists" }), "existe");
  assert.equal(resultadoCriarConta(422, { error_code: "weak_password" }), "erro");
  assert.equal(resultadoCriarConta(422, null), "erro");
  assert.equal(resultadoCriarConta(500, { msg: "falhou" }), "erro");
});

test("linhaSemSegredo descarta anon key, service_role key, JWT, sb_secret_ e postgresql:// e deixa passar Started supabase local development setup.", () => {
  const descartadas = [
    `        anon key: ${ANON}`,
    `service_role key: ${SERVICO}`,
    `   ${ANON}`,
    "│ Secret         │ sb_secret_falsofalsofalsofalso               │",
    "│ Publishable    │ sb_publishable_falsofalsofalso               │",
    `│ URL     │ ${BANCO} │`,
    "          JWT secret: super-secret-jwt-token-with-at-least-32-characters-long",
    "   S3 Access Key: 625729a08b95bf1b7ff351a663f3a23c",
    '  "d": "falsofalsofalso",',
  ];
  for (const linha of descartadas) assert.equal(linhaSemSegredo(linha), null, linha);

  const passam = [
    "Started supabase local development setup.",
    "         API URL: http://127.0.0.1:54321",
    "Applying migration 20260101000000_inicio.sql...",
  ];
  for (const linha of passam) assert.equal(linhaSemSegredo(linha), linha);
});

test("portaLivrePelosCodigos: ocupada em 127.0.0.1 ou ::1 é ocupada; host inexistente é livre", () => {
  assert.equal(portaLivrePelosCodigos([null, null, null]), true);
  assert.equal(portaLivrePelosCodigos([null, null, "EADDRNOTAVAIL"]), true);
  assert.equal(portaLivrePelosCodigos([null, null, "EAFNOSUPPORT"]), true);
  assert.equal(portaLivrePelosCodigos(["EADDRINUSE"]), false);
  assert.equal(portaLivrePelosCodigos([null, "EADDRINUSE"]), false);
  assert.equal(portaLivrePelosCodigos([null, null, "EADDRINUSE"]), false);
  assert.equal(portaLivrePelosCodigos([null, "EACCES"]), false);
});

test("mesmoProcesso: só o que começou pouco antes do iniciadoEm", () => {
  const iniciadoEm = "2026-12-28T10:00:00.000Z";
  assert.equal(mesmoProcesso(new Date("2026-12-28T09:59:59.500Z"), iniciadoEm), true);
  assert.equal(mesmoProcesso(new Date("2026-12-28T10:00:01.000Z"), iniciadoEm), true);
  // PID reusado: o processo novo começou bem depois (janela fechada, reboot)
  assert.equal(mesmoProcesso(new Date("2026-12-28T10:05:00.000Z"), iniciadoEm), false);
  assert.equal(mesmoProcesso(new Date("2026-12-29T08:00:00.000Z"), iniciadoEm), false);
  assert.equal(mesmoProcesso(new Date("2026-12-27T10:00:00.000Z"), iniciadoEm), false);
  assert.equal(mesmoProcesso(null, iniciadoEm), false);
  assert.equal(mesmoProcesso(new Date("2026-12-28T10:00:00.000Z"), "lixo"), false);
});

test("ambienteSemVite tira as VITE_* e deixa o resto", () => {
  const ambiente = {
    PATH: "/bin",
    VITE_CHAVE_PUBLICA_SUPABASE: "chave-falsa-do-e2e",
    VITE_URL_SERVIDOR: "http://outro",
    BDV_IP: "10.0.0.2",
  };
  assert.deepEqual(ambienteSemVite(ambiente), { PATH: "/bin", BDV_IP: "10.0.0.2" });
  assert.equal(ambiente.VITE_URL_SERVIDOR, "http://outro");
});

test("senhaDaConta: só a gerada agora é marcada como gerada", () => {
  const gerar = () => "gerada";
  assert.deepEqual(senhaDaConta("do-ambiente", "do-arquivo", gerar), {
    senha: "do-ambiente",
    gerada: false,
  });
  assert.deepEqual(senhaDaConta(undefined, "do-arquivo", gerar), {
    senha: "do-arquivo",
    gerada: false,
  });
  assert.deepEqual(senhaDaConta("", "", gerar), { senha: "gerada", gerada: true });
  assert.deepEqual(senhaDaConta(undefined, undefined, gerar), { senha: "gerada", gerada: true });
});

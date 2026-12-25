import type {
  ConfigJogo,
  DadosAvatar,
  EstadoJogo,
  EstadoParticipacao,
  Evento,
  Participacao,
  Resposta,
  ResultadoRodada,
  Rodada,
} from "@bdv/domain";
import postgres, { type Sql, type TransactionSql } from "postgres";
import type { Config } from "../config.ts";
import {
  BancoIndisponivel,
  type RegistroJogo,
  type Repositorio,
  type ResumoJogo,
} from "./repositorio.ts";

/**
 * `connect_timeout` curto: o padrão de 30 s é longo demais para um `ola` esperando.
 * `prepare: false` quando a conexão passa pelo pooler no modo transação.
 */
export function conectarBanco(config: Pick<Config, "urlBanco" | "prepararConsultas">): Sql {
  return postgres(config.urlBanco, {
    max: 5,
    connect_timeout: 5,
    prepare: config.prepararConsultas,
    onnotice: false,
  });
}

const CODIGOS_INDISPONIVEL = new Set([
  // postgres.js 4.3
  "CONNECTION_CLOSED",
  "CONNECTION_DESTROYED",
  "CONNECT_TIMEOUT",
  // Node
  "ECONNREFUSED",
  "ETIMEDOUT",
  "ENOTFOUND",
  "EHOSTUNREACH",
  // Postgres: admin_shutdown, cannot_connect_now, too_many_connections
  "57P01",
  "57P03",
  "53300",
  // Postgres, transitórios: serialization_failure, deadlock_detected, query_canceled
  "40001",
  "40P01",
  "57014",
]);

/**
 * Erro de banco fora do ar, sem conexão ou transitório (vale tentar de novo); inclui a classe 08
 * (connection exception).
 */
export function ehIndisponivel(e: unknown): boolean {
  if (typeof e !== "object" || e === null) return false;
  const { code, errors, cause } = e as { code?: unknown; errors?: unknown; cause?: unknown };
  if (typeof code === "string" && (CODIGOS_INDISPONIVEL.has(code) || /^08/.test(code))) return true;
  // o Node junta as tentativas de cada endereço (IPv4 e IPv6) num AggregateError
  if (Array.isArray(errors) && errors.some(ehIndisponivel)) return true;
  return cause !== undefined && cause !== e && ehIndisponivel(cause);
}

async function protegido<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (ehIndisponivel(e)) throw new BancoIndisponivel(e);
    throw e;
  }
}

/** Fronteira do tempo: milissegundos no domínio, `timestamptz` no banco. */
const instante = (ms: number): string => new Date(ms).toISOString();
const ms = (data: Date): number => data.getTime();
const msOuNulo = (data: Date | null): number | null => (data === null ? null : data.getTime());

type LinhaJogo = {
  codigo: string;
  nome: string;
  organizador_id: string;
  config: ConfigJogo;
  escalacao: string[];
  segredo_telao: string;
  encerrado_em: Date | null;
  apagado_em: Date | null;
};

type LinhaParticipacao = {
  id: string;
  identidade: string;
  nome: string;
  avatar: DadosAvatar;
  estado: EstadoParticipacao;
  pedido_em: Date;
  ja_participou: boolean;
  /** Última transição em `presenca`, se houver. */
  ultima_para: "online" | "offline" | null;
  ultima_em: Date | null;
};

type LinhaRodada = {
  id: string;
  numero: number;
  escalados: string[];
  duracao_amarelo_ms: number;
  iniciada_em: Date;
  estado: Rodada["estado"];
  fechada_em: Date | null;
  resultado: ResultadoRodada | null;
  desempate_de: string | null;
};

type LinhaResposta = {
  rodada: string;
  participacao: string;
  tipo: Resposta["tipo"];
  ms: number | null;
};

function resposta(linha: LinhaResposta): Resposta {
  if (linha.tipo === "tempo") {
    if (linha.ms === null) throw new Error(`Resposta de tempo sem ms: ${linha.rodada}`);
    return { tipo: "tempo", ms: linha.ms };
  }
  return { tipo: linha.tipo };
}

/** Só os campos gravados; presença não vai em `participacoes`. */
function participacaoMudou(a: Participacao | undefined, b: Participacao): boolean {
  return (
    a === undefined ||
    a.identidade !== b.identidade ||
    a.nome !== b.nome ||
    a.avatar.estilo !== b.avatar.estilo ||
    a.avatar.semente !== b.avatar.semente ||
    a.estado !== b.estado ||
    a.pedidoEm !== b.pedidoEm ||
    a.jaParticipou !== b.jaParticipou
  );
}

function mesmosItens(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

export function criarRepositorioPostgres(sql: Sql): Repositorio {
  async function gravarDiferenca(
    tx: TransactionSql,
    anterior: EstadoJogo,
    novo: EstadoJogo,
    eventos: Evento[],
    agora: number,
    instantes: readonly number[] = [],
  ): Promise<void> {
    const codigo = novo.codigo;
    /** Cada evento no próprio instante; sem ele, no `agora` da gravação. */
    const quandoDe = (i: number) => instante(instantes[i] ?? agora);
    const iEncerrou = eventos.findIndex((e) => e.tipo === "jogoEncerrado");
    const encerradoEm = iEncerrou === -1 ? instante(agora) : quandoDe(iEncerrou);
    if (
      anterior.nome !== novo.nome ||
      !mesmosItens(anterior.escalacao, novo.escalacao) ||
      anterior.encerrado !== novo.encerrado
    ) {
      await tx`
        update jogos set
          nome = ${novo.nome},
          escalacao = ${novo.escalacao}::text[],
          encerrado_em = case when ${novo.encerrado}::boolean
            then coalesce(encerrado_em, ${encerradoEm}::timestamptz) end
        where codigo = ${codigo}`;
    }

    // Na ordem do estado, que é a de inserção: o `ordem` (serial) nasce no insert e não muda.
    for (const p of Object.values(novo.participacoes)) {
      const antes = anterior.participacoes[p.id];
      if (antes === p || !participacaoMudou(antes, p)) continue;
      await tx`
        insert into participacoes
          (id, jogo, identidade, nome, avatar, estado, pedido_em, ja_participou)
        values (
          ${p.id}, ${codigo}, ${p.identidade}, ${p.nome},
          ${tx.json({ estilo: p.avatar.estilo, semente: p.avatar.semente })}::jsonb,
          ${p.estado}, ${instante(p.pedidoEm)}::timestamptz, ${p.jaParticipou}::boolean
        )
        on conflict (id) do update set
          identidade = excluded.identidade,
          nome = excluded.nome,
          avatar = excluded.avatar,
          estado = excluded.estado,
          pedido_em = excluded.pedido_em,
          ja_participou = excluded.ja_participou`;
      // Quem entra nasce online sem evento de presença: a entrada é a primeira transição, para
      // que uma queda do processo seja registrada na carga.
      if (antes === undefined && p.presenca === "online")
        await tx`
          insert into presenca (participacao, para, em)
          select ${p.id}, 'online', ${instante(p.pedidoEm)}::timestamptz
          where not exists (
            select 1 from presenca
            where participacao = ${p.id}
              and para = 'online'
              and em = ${instante(p.pedidoEm)}::timestamptz
          )`;
    }

    // Em ordem de número: o desempate referencia a rodada original, gravada antes.
    const rodadasAntes = new Map(anterior.rodadas.map((r) => [r.id, r]));
    for (const r of novo.rodadas) {
      const antes = rodadasAntes.get(r.id);
      if (antes === r) continue;
      await tx`
        insert into rodadas (
          id, jogo, numero, escalados, duracao_amarelo_ms, iniciada_em,
          estado, fechada_em, resultado, desempate_de
        ) values (
          ${r.id}, ${codigo}, ${r.numero}, ${r.escalados}::text[], ${r.duracaoAmareloMs},
          ${instante(r.iniciadaEm)}::timestamptz, ${r.estado},
          ${r.fechadaEm === null ? null : instante(r.fechadaEm)}::timestamptz,
          ${r.resultado === null ? null : tx.json(r.resultado)}::jsonb,
          ${r.desempateDe}
        )
        on conflict (id) do update set
          escalados = excluded.escalados,
          duracao_amarelo_ms = excluded.duracao_amarelo_ms,
          iniciada_em = excluded.iniciada_em,
          estado = excluded.estado,
          fechada_em = excluded.fechada_em,
          resultado = excluded.resultado,
          desempate_de = excluded.desempate_de`;
      for (const [participacao, resp] of Object.entries(r.respostas)) {
        if (antes?.respostas[participacao] === resp) continue;
        await tx`
          insert into respostas (rodada, participacao, tipo, ms)
          values (${r.id}, ${participacao}, ${resp.tipo}, ${resp.tipo === "tempo" ? resp.ms : null}::int)
          on conflict (rodada, participacao) do update set tipo = excluded.tipo, ms = excluded.ms`;
      }
    }

    // Sessões e presença vêm dos eventos; os `where not exists` deixam a regravação inofensiva.
    for (const [i, evento] of eventos.entries()) {
      const quando = quandoDe(i);
      switch (evento.tipo) {
        case "entradaAceita":
          await tx`
            insert into sessoes (participacao, inicio)
            select ${evento.participacaoId}, ${quando}::timestamptz
            where not exists (
              select 1 from sessoes where participacao = ${evento.participacaoId} and fim is null
            )`;
          break;
        case "jogadorSaiu":
        case "jogadorRemovido":
          await tx`
            update sessoes set fim = ${quando}::timestamptz
            where participacao = ${evento.participacaoId} and fim is null`;
          break;
        case "jogoEncerrado":
          await tx`
            update sessoes set fim = ${quando}::timestamptz
            where fim is null
              and participacao in (select id from participacoes where jogo = ${codigo})`;
          break;
        case "presencaMudou":
          await tx`
            insert into presenca (participacao, para, em)
            select ${evento.participacaoId}, ${evento.para}, ${instante(evento.em)}::timestamptz
            where not exists (
              select 1 from presenca
              where participacao = ${evento.participacaoId}
                and para = ${evento.para}
                and em = ${instante(evento.em)}::timestamptz
            )`;
          break;
        default:
          break;
      }
    }
  }

  return {
    criarJogo: (p) =>
      protegido(async () => {
        const vazio: EstadoJogo = { ...p.estado, participacoes: {}, rodadas: [] };
        return sql.begin(async (tx) => {
          const criados = await tx`
            insert into jogos
              (codigo, nome, organizador_id, config, escalacao, segredo_telao, encerrado_em, criado_em)
            values (
              ${p.estado.codigo}, ${p.estado.nome}, ${p.organizadorId}::uuid,
              ${tx.json(p.estado.config)}::jsonb, ${p.estado.escalacao}::text[],
              ${p.segredoTelao},
              ${p.estado.encerrado ? instante(p.agora) : null}::timestamptz,
              ${instante(p.agora)}::timestamptz
            )
            on conflict (codigo) do nothing
            returning codigo`;
          if (criados.length === 0) return "codigoEmUso" as const;
          // Um estado que já nasce com participações ou rodadas é gravado como diferença do vazio.
          await gravarDiferenca(tx, vazio, p.estado, [], p.agora);
          return "ok" as const;
        });
      }),

    carregarJogo: (codigo, agora) =>
      protegido(() =>
        sql.begin(async (tx): Promise<RegistroJogo | null> => {
          const [jogo] = await tx<LinhaJogo[]>`
            select codigo, nome, organizador_id, config, escalacao, segredo_telao,
              encerrado_em, apagado_em
            from jogos where codigo = ${codigo}
            for update`;
          if (jogo === undefined) return null;

          const linhasParticipacoes = await tx<LinhaParticipacao[]>`
            select p.id, p.identidade, p.nome, p.avatar, p.estado, p.pedido_em, p.ja_participou,
              u.para as ultima_para, u.em as ultima_em
            from participacoes p
            left join lateral (
              select para, em from presenca where participacao = p.id
              order by em desc, id desc limit 1
            ) u on true
            where p.jogo = ${codigo}
            order by p.ordem`;
          const linhasRodadas = await tx<LinhaRodada[]>`
            select id, numero, escalados, duracao_amarelo_ms, iniciada_em, estado, fechada_em,
              resultado, desempate_de
            from rodadas where jogo = ${codigo} order by numero`;
          const linhasRespostas = await tx<LinhaResposta[]>`
            select r.rodada, r.participacao, r.tipo, r.ms
            from respostas r join rodadas d on d.id = r.rodada
            where d.jogo = ${codigo}
            order by r.criado_em, r.participacao`;

          const participacoes: Record<string, Participacao> = {};
          for (const l of linhasParticipacoes)
            participacoes[l.id] = {
              id: l.id,
              identidade: l.identidade,
              nome: l.nome,
              avatar: { estilo: l.avatar.estilo, semente: l.avatar.semente },
              estado: l.estado,
              presenca: "offline",
              presencaDesde: agora,
              vistoPorUltimo:
                l.ultima_para === null || l.ultima_em === null
                  ? null
                  : l.ultima_para === "offline"
                    ? ms(l.ultima_em)
                    : agora,
              pedidoEm: ms(l.pedido_em),
              jaParticipou: l.ja_participou,
            };

          const respostas = new Map<string, Record<string, Resposta>>();
          for (const l of linhasRespostas) {
            const daRodada = respostas.get(l.rodada) ?? {};
            daRodada[l.participacao] = resposta(l);
            respostas.set(l.rodada, daRodada);
          }
          const rodadas: Rodada[] = linhasRodadas.map((l) => ({
            id: l.id,
            numero: l.numero,
            escalados: [...l.escalados],
            duracaoAmareloMs: l.duracao_amarelo_ms,
            iniciadaEm: ms(l.iniciada_em),
            respostas: respostas.get(l.id) ?? {},
            estado: l.estado,
            fechadaEm: msOuNulo(l.fechada_em),
            resultado: l.resultado,
            desempateDe: l.desempate_de,
          }));

          const estado: EstadoJogo = {
            codigo: jogo.codigo,
            nome: jogo.nome,
            encerrado: jogo.encerrado_em !== null,
            participacoes,
            escalacao: [...jogo.escalacao],
            rodadas,
            config: jogo.config,
          };
          const registro: RegistroJogo = {
            estado,
            organizadorId: jogo.organizador_id,
            segredoTelao: jogo.segredo_telao,
            apagado: jogo.apagado_em !== null,
          };
          if (registro.apagado) return registro;

          // O reinício vira um corte: fecham-se as sessões abertas e cada ativo ganha uma nova
          // (RN-68), salvo se o jogo já terminou; quem ficou online ganha a transição para
          // offline. Tudo no instante da carga.
          const quando = instante(agora);
          await tx`
            update sessoes set fim = ${quando}::timestamptz
            where fim is null
              and participacao in (select id from participacoes where jogo = ${codigo})`;
          const ativos =
            jogo.encerrado_em === null
              ? linhasParticipacoes.filter((l) => l.estado === "ativo").map((l) => l.id)
              : [];
          if (ativos.length > 0)
            await tx`
              insert into sessoes (participacao, inicio)
              select unnest(${ativos}::text[]), ${quando}::timestamptz`;
          const online = linhasParticipacoes
            .filter((l) => l.ultima_para === "online")
            .map((l) => l.id);
          if (online.length > 0)
            await tx`
              insert into presenca (participacao, para, em)
              select unnest(${online}::text[]), 'offline', ${quando}::timestamptz`;
          return registro;
        }),
      ),

    listarJogos: (organizadorId) =>
      protegido(async (): Promise<ResumoJogo[]> => {
        const linhas = await sql<
          {
            codigo: string;
            nome: string;
            encerrado_em: Date | null;
            criado_em: Date;
            rodadas: number;
          }[]
        >`
          select j.codigo, j.nome, j.encerrado_em, j.criado_em,
            (select count(*)::int from rodadas r where r.jogo = j.codigo) as rodadas
          from jogos j
          where j.organizador_id = ${organizadorId}::uuid and j.apagado_em is null
          order by j.criado_em desc, j.codigo`;
        return linhas.map((l) => ({
          codigo: l.codigo,
          nome: l.nome,
          encerrado: l.encerrado_em !== null,
          rodadas: l.rodadas,
          criadoEm: ms(l.criado_em),
        }));
      }),

    gravar: (anterior, novo, eventos, agora, instantes) =>
      protegido(async () => {
        await sql.begin((tx) => gravarDiferenca(tx, anterior, novo, eventos, agora, instantes));
      }),

    marcarApagado: (codigo, agora) =>
      protegido(async () => {
        await sql`
          update jogos set apagado_em = coalesce(apagado_em, ${instante(agora)}::timestamptz)
          where codigo = ${codigo}`;
      }),

    trocarSegredoTelao: (codigo, segredo) =>
      protegido(async () => {
        await sql`update jogos set segredo_telao = ${segredo} where codigo = ${codigo}`;
      }),
  };
}

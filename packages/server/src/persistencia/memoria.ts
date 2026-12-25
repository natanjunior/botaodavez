import type { EstadoJogo, EstadoPresenca, Participacao } from "@bdv/domain";
import {
  BancoIndisponivel,
  type RegistroJogo,
  type Repositorio,
  type ResumoJogo,
} from "./repositorio.ts";

/**
 * Repositório em memória para os testes do salão e da fila. Imita a carga do Postgres (todos
 * offline, `vistoPorUltimo` pela última transição gravada) e guarda cópias, nunca o objeto
 * recebido. `foraDoAr = true` faz todo método rejeitar com `BancoIndisponivel`.
 */
export type RepositorioMemoria = Repositorio & { foraDoAr: boolean };

type Guardado = {
  estado: EstadoJogo;
  organizadorId: string;
  segredoTelao: string;
  apagadoEm: number | null;
  criadoEm: number;
  /** Última transição de presença gravada, por participação. */
  ultimaPresenca: Map<string, { para: EstadoPresenca; em: number }>;
};

export function criarRepositorioMemoria(): RepositorioMemoria {
  const jogos = new Map<string, Guardado>();

  const exigir = (codigo: string): Guardado => {
    const guardado = jogos.get(codigo);
    if (guardado === undefined) throw new Error(`Jogo ${codigo} não existe`);
    return guardado;
  };

  const repo: RepositorioMemoria = {
    foraDoAr: false,

    async criarJogo(p) {
      verificar();
      if (jogos.has(p.estado.codigo)) return "codigoEmUso";
      jogos.set(p.estado.codigo, {
        estado: structuredClone(p.estado),
        organizadorId: p.organizadorId,
        segredoTelao: p.segredoTelao,
        apagadoEm: null,
        criadoEm: p.agora,
        ultimaPresenca: new Map(),
      });
      const guardado = exigir(p.estado.codigo);
      registrarEntradas(guardado, { ...p.estado, participacoes: {} }, p.estado);
      return "ok";
    },

    async carregarJogo(codigo, agora): Promise<RegistroJogo | null> {
      verificar();
      const guardado = jogos.get(codigo);
      if (guardado === undefined) return null;
      const apagado = guardado.apagadoEm !== null;
      const participacoes: Record<string, Participacao> = {};
      for (const p of Object.values(guardado.estado.participacoes)) {
        const ultima = guardado.ultimaPresenca.get(p.id);
        participacoes[p.id] = {
          ...structuredClone(p),
          presenca: "offline",
          presencaDesde: agora,
          vistoPorUltimo:
            ultima === undefined ? null : ultima.para === "offline" ? ultima.em : agora,
        };
        // como no Postgres: quem ficou online ganha a transição para offline na carga
        if (!apagado && ultima?.para === "online")
          guardado.ultimaPresenca.set(p.id, { para: "offline", em: agora });
      }
      return {
        estado: { ...structuredClone(guardado.estado), participacoes },
        organizadorId: guardado.organizadorId,
        segredoTelao: guardado.segredoTelao,
        apagado,
      };
    },

    async listarJogos(organizadorId): Promise<ResumoJogo[]> {
      verificar();
      return [...jogos.values()]
        .filter((g) => g.organizadorId === organizadorId && g.apagadoEm === null)
        .sort((a, b) => b.criadoEm - a.criadoEm)
        .map((g) => ({
          codigo: g.estado.codigo,
          nome: g.estado.nome,
          encerrado: g.estado.encerrado,
          rodadas: g.estado.rodadas.length,
          criadoEm: g.criadoEm,
        }));
    },

    async gravar(anterior, novo, eventos) {
      verificar();
      const guardado = exigir(novo.codigo);
      guardado.estado = structuredClone(novo);
      registrarEntradas(guardado, anterior, novo);
      for (const evento of eventos)
        if (evento.tipo === "presencaMudou")
          guardado.ultimaPresenca.set(evento.participacaoId, { para: evento.para, em: evento.em });
    },

    async marcarApagado(codigo, agora) {
      verificar();
      const guardado = exigir(codigo);
      guardado.apagadoEm ??= agora;
    },

    async trocarSegredoTelao(codigo, segredo) {
      verificar();
      exigir(codigo).segredoTelao = segredo;
    },
  };

  /** Como no Postgres: participação nova que nasce online grava a transição em `pedidoEm`. */
  function registrarEntradas(guardado: Guardado, anterior: EstadoJogo, novo: EstadoJogo): void {
    for (const p of Object.values(novo.participacoes))
      if (!(p.id in anterior.participacoes) && p.presenca === "online")
        guardado.ultimaPresenca.set(p.id, { para: "online", em: p.pedidoEm });
  }

  function verificar(): void {
    if (repo.foraDoAr) throw new BancoIndisponivel();
  }

  return repo;
}

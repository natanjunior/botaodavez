import type { ItemOrdemVisivel, Resposta, RodadaVisivel } from "@bdv/domain";
import type { DadosAvatar } from "../componentes/avatar/estilos.ts";
import type { EstadoBotao } from "../componentes/BotaoRodada.tsx";
import type { ItemLista } from "../componentes/DisplayLista.tsx";
import type { TomMensagem } from "../componentes/DisplayMensagem.tsx";
import { emSegundos } from "./formato.ts";
import type { RetratoJogo, Tela } from "./telaDoJogador.ts";
import {
  apoioEmpate,
  E_O_VENCEDOR,
  EMPATE,
  NAO_APERTOU,
  NINGUEM_VENCEU,
  OS_DOIS_GANHAM,
  PROXIMA_RODADA,
  perdeuNa,
  posicaoN,
  QUEIMOU,
  RODADA_PARADA,
  rodadaN,
  TODOS_GANHAM,
  VOCE_FOI_ESCALADO,
  vaoDisputar,
  venceu,
} from "./textos.ts";

export type TelaDoCard = Extract<
  Tela,
  { tipo: "sala" | "escalado" | "rodada" | "espectador" | "resultado" | "parada" }
>;
export type BotaoDoCard =
  | { tipo: "fixo"; estado: EstadoBotao; rotulo?: string }
  | { tipo: "rodada" };
/** O painel do resultado, como o `ModuloResultado` mostrava. */
export type PainelDoFim = {
  tom: TomMensagem;
  titulo: string;
  apoio?: string;
  valor?: string;
  avatar?: DadosAvatar;
};
export type DisplayDoCard =
  | { tipo: "ultimoVencedor" }
  | { tipo: "confronto"; destaque: string | null; texto: string }
  | { tipo: "foraDesta" }
  | { tipo: "assistindo"; linhas: { id: string; nome: string; respondeu: boolean }[] }
  | { tipo: "revelacao"; texto: string }
  /** `painel` e `meuTempo` nulos não saem; `meuTempo` vazio é a janela sem número. */
  | { tipo: "resultado"; painel: PainelDoFim | null; meuTempo: string | null; ordem: ItemLista[] };
export type MomentoDoCard = {
  titulo: string;
  botao: BotaoDoCard;
  display: DisplayDoCard;
  escaladoParaProxima: boolean;
};

type Resultado = NonNullable<RodadaVisivel["resultado"]>;

const fixo = (estado: EstadoBotao, rotulo?: string): BotaoDoCard =>
  rotulo === undefined ? { tipo: "fixo", estado } : { tipo: "fixo", estado, rotulo };

/** Os nomes desses ids, na ordem dada; quem já saiu do jogo fica de fora. */
function nomes(r: RetratoJogo, ids: readonly string[]): string[] {
  const porId = new Map(r.jogadores.map((j) => [j.participacaoId, j.nome]));
  return ids.flatMap((id) => porId.get(id) ?? []);
}

/** A frase da N9: quem vai disputar. */
function confronto(r: RetratoJogo, ids: readonly string[], destaque: string | null): DisplayDoCard {
  return { tipo: "confronto", destaque, texto: vaoDisputar(nomes(r, ids)) };
}

/** O que eu fiz na rodada: pela ordem do resultado, senão pela minha resposta; `null` se nada. */
function minhaResposta(r: RetratoJogo): { situacao: Resposta["tipo"]; ms: number | null } | null {
  const eu = r.eu;
  const rodada = r.rodada;
  if (eu === null || rodada === null) return null;
  const item = rodada.resultado?.ordem.find((i) => i.participacaoId === eu);
  if (item !== undefined) return { situacao: item.situacao, ms: item.ms };
  const resposta = rodada.respostas[eu];
  if (resposta === undefined) return null;
  return { situacao: resposta.tipo, ms: resposta.tipo === "tempo" ? resposta.ms : null };
}

/** APERTOU, QUEIMOU! ou NÃO APERTOU: o estado de resposta, sem posição nem vitória. */
function estadoDaResposta(situacao: Resposta["tipo"]): EstadoBotao {
  return situacao === "tempo" ? "apertou" : situacao;
}

function escaladoNaRodada(r: RetratoJogo): boolean {
  const eu = r.eu;
  return eu !== null && (r.rodada?.escalados.includes(eu) ?? false);
}

/** O nome de um vencedor: pela `ordem` (que leva quem já saiu), senão pelos jogadores. */
function nomeDe(r: RetratoJogo, resultado: Resultado, id: string): string {
  return (
    resultado.ordem.find((i) => i.participacaoId === id)?.nome ??
    r.jogadores.find((j) => j.participacaoId === id)?.nome ??
    ""
  );
}

const pendente = (resultado: Resultado) =>
  resultado.tipo === "empate" && resultado.empate === "pendente";
const comVencedor = (resultado: Resultado) =>
  resultado.tipo === "vencedor" || (resultado.tipo === "empate" && resultado.empate === "dividido");

/** O botão no fim da rodada (resultado ou parada). */
function botaoDoFim(r: RetratoJogo, resultado: Resultado | null): BotaoDoCard {
  if (!escaladoNaRodada(r)) return fixo("aguarde");
  const minha = minhaResposta(r);
  // Na parada ninguém perde nem vence: só o que eu fiz (J-09).
  if (resultado === null || resultado.tipo === "parada")
    return fixo(estadoDaResposta(minha?.situacao ?? "naoApertou"));
  const eu = r.eu ?? "";
  const situacao = minha?.situacao ?? "naoApertou";
  const venci = resultado.vencedores.includes(eu);
  if (venci && comVencedor(resultado)) return fixo("venceu");
  // Empate ainda sem decisão (ou desempatado): o meu tempo, neutro (D-66).
  if (venci && resultado.tipo === "empate" && resultado.empate !== "ignorado")
    return fixo("apertou", emSegundos(minha?.ms ?? null));
  if (situacao !== "tempo") return fixo(situacao);
  if (!comVencedor(resultado) && !pendente(resultado)) return fixo("apertou");
  const posicao = resultado.ordem.find((i) => i.participacaoId === eu)?.posicao ?? null;
  return posicao === null ? fixo("perdeu") : fixo("perdeu", perdeuNa(posicao));
}

/** Eu ganhei sozinho ou dividindo: o botão já diz VOCÊ GANHOU! (N14). */
function ganhei(r: RetratoJogo, resultado: Resultado | null): boolean {
  return (
    resultado !== null &&
    comVencedor(resultado) &&
    r.eu !== null &&
    resultado.vencedores.includes(r.eu)
  );
}

function painelDoFim(r: RetratoJogo, resultado: Resultado | null): PainelDoFim {
  if (resultado === null || resultado.tipo === "parada")
    return { tom: "parada", titulo: RODADA_PARADA };
  const quem = resultado.vencedores.map((id) => nomeDe(r, resultado, id)).join(" × ");
  switch (resultado.tipo) {
    case "vencedor": {
      const id = resultado.vencedores[0] ?? "";
      const item = resultado.ordem.find((i) => i.participacaoId === id);
      const avatar = item?.avatar ?? r.jogadores.find((j) => j.participacaoId === id)?.avatar;
      const valor = emSegundos(item?.ms ?? null);
      return {
        tom: "vitoria",
        titulo: venceu(nomeDe(r, resultado, id)),
        ...(avatar === undefined ? {} : { avatar }),
        ...(valor === "" ? {} : { valor }),
      };
    }
    case "ninguem":
      return { tom: "semVencedor", titulo: NINGUEM_VENCEU };
    case "empate":
      // D-66
      switch (resultado.empate) {
        case "dividido":
          return {
            tom: "vitoria",
            titulo: resultado.vencedores.length > 2 ? TODOS_GANHAM : OS_DOIS_GANHAM,
            apoio: quem,
          };
        case "ignorado":
          return { tom: "semVencedor", titulo: NINGUEM_VENCEU };
        case "desempatado":
          return { tom: "empate", titulo: EMPATE };
        default:
          return { tom: "empate", titulo: EMPATE, apoio: apoioEmpate(quem) };
      }
  }
}

/** Uma linha da ordem: o meu tempo e o do vencedor (D-26); na parada, sem posições (J-09). */
function linhaDaOrdem(
  i: ItemOrdemVisivel,
  r: RetratoJogo,
  resultado: Resultado,
  parada: boolean,
): ItemLista {
  const detalhe =
    i.situacao === "queimou" ? QUEIMOU : i.situacao === "naoApertou" ? NAO_APERTOU : undefined;
  const meu = i.participacaoId === r.eu;
  const veTempo = meu || resultado.vencedores.includes(i.participacaoId);
  return {
    id: i.participacaoId,
    nome: i.nome,
    avatar: i.avatar,
    ...(parada || i.posicao === null ? {} : { posicao: posicaoN(i.posicao) }),
    ...(detalhe === undefined ? {} : { detalhe }),
    ...(i.ms === null || !veTempo ? {} : { valor: emSegundos(i.ms) }),
    destaque: meu,
  };
}

function displayDoFim(r: RetratoJogo, resultado: Resultado | null): DisplayDoCard {
  const parada = resultado === null || resultado.tipo === "parada";
  const venci = ganhei(r, resultado);
  return {
    tipo: "resultado",
    painel: venci ? null : painelDoFim(r, resultado),
    // só de quem disputou, e nunca de quem ganhou
    meuTempo: venci || !escaladoNaRodada(r) ? null : emSegundos(minhaResposta(r)?.ms ?? null),
    ordem:
      resultado === null ? [] : resultado.ordem.map((i) => linhaDaOrdem(i, r, resultado, parada)),
  };
}

/**
 * O card da rodada do celular por momento (spec R1 §7.4): título, botão e display principal.
 * `revelando` é a pausa da D-57 (o `useRevelacao`), que a tela não sabe.
 */
export function displayDoMomento(e: {
  tela: TelaDoCard;
  retrato: RetratoJogo;
  revelando: boolean;
}): MomentoDoCard {
  const { tela, retrato: r } = e;
  const titulo = rodadaN(r.rodada?.numero ?? 0);
  const semProxima = { escaladoParaProxima: false };
  switch (tela.tipo) {
    case "sala":
      return {
        titulo: PROXIMA_RODADA,
        botao: fixo("aguarde"),
        // N9, J-10: com escalação montada, quem vai disputar
        display:
          r.escalacao.length >= 2
            ? { tipo: "confronto", destaque: null, texto: vaoDisputar(nomes(r, r.escalacao)) }
            : { tipo: "ultimoVencedor" },
        ...semProxima,
      };
    case "escalado":
      return {
        titulo: PROXIMA_RODADA,
        botao: fixo("espera"),
        display: confronto(r, r.escalacao, VOCE_FOI_ESCALADO),
        ...semProxima,
      };
    case "rodada":
      if (tela.foraDesta)
        return {
          titulo,
          botao: fixo("naoApertou"),
          display: { tipo: "foraDesta" },
          ...semProxima,
        };
      return {
        titulo,
        botao: { tipo: "rodada" },
        display: confronto(r, r.rodada?.escalados ?? [], null),
        ...semProxima,
      };
    case "espectador": {
      const rodada = r.rodada;
      const porId = new Map(r.jogadores.map((j) => [j.participacaoId, j.nome]));
      // CEN-30: só "já respondeu", sem tempo nem o tipo da resposta
      const linhas = (rodada?.escalados ?? []).flatMap((id) => {
        const nome = porId.get(id);
        return nome === undefined
          ? []
          : [{ id, nome, respondeu: rodada?.respondeu.includes(id) ?? false }];
      });
      return {
        titulo,
        botao: fixo("aguarde"),
        display: { tipo: "assistindo", linhas },
        ...semProxima,
      };
    }
    case "resultado":
    case "parada": {
      const resultado = r.rodada?.id === tela.rodadaId ? r.rodada.resultado : null;
      if (e.revelando && tela.tipo === "resultado") {
        const minha = minhaResposta(r);
        return {
          titulo,
          botao: !escaladoNaRodada(r)
            ? fixo("aguarde")
            : fixo(estadoDaResposta(minha?.situacao ?? "naoApertou")),
          display: { tipo: "revelacao", texto: E_O_VENCEDOR },
          ...semProxima,
        };
      }
      return {
        titulo,
        botao: botaoDoFim(r, tela.tipo === "parada" ? null : resultado),
        display: displayDoFim(r, resultado),
        escaladoParaProxima: tela.escaladoParaProxima,
      };
    }
  }
}

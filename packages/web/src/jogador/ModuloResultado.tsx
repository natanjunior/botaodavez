import type { ItemOrdemVisivel, Retrato, RodadaVisivel } from "@bdv/domain";
import { useEffect, useRef, useState } from "react";
import { lerSonda } from "../aparelho/sonda.ts";
import type { Som } from "../aparelho/sons.ts";
import { Aviso } from "../componentes/Aviso.tsx";
import type { DadosAvatar } from "../componentes/avatar/estilos.ts";
import { Bloco } from "../componentes/Bloco.tsx";
import { BotaoRodada, type EstadoBotao } from "../componentes/BotaoRodada.tsx";
import { DisplayNumero } from "../componentes/Display.tsx";
import { DisplayLista, type ItemLista } from "../componentes/DisplayLista.tsx";
import { DisplayMensagem, type TomMensagem } from "../componentes/DisplayMensagem.tsx";
import { Confete } from "./Confete.tsx";
import { emSegundos } from "./formato.ts";
import { memoriaDe } from "./memoriaDaPagina.ts";
import type { Tela } from "./telaDoJogador.ts";
import {
  apoioEmpate,
  E_O_VENCEDOR,
  EMPATE,
  ESCALADO_PROXIMA,
  MEU_TEMPO,
  NAO_APERTOU,
  NINGUEM_VENCEU,
  ORDEM_DE_CHEGADA,
  OS_DOIS_GANHAM,
  perdeuNa,
  posicaoN,
  QUEIMOU,
  RODADA_PARADA,
  rodadaN,
  SEM_ORDEM,
  TODOS_GANHAM,
  venceu,
} from "./textos.ts";

/** O suspense da revelação (D-57). A sonda do e2e pode encurtar. */
export const PAUSA_REVELACAO_MS = 1500;

/** `"10,000"` (o limite do verde) cabe em 5 casas, como no `ModuloRodada`. */
const CASAS_TEMPO = 5;

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;
type TelaResultado = Extract<Tela, { tipo: "resultado" | "parada" }>;
type Resultado = NonNullable<RodadaVisivel["resultado"]>;

type Mensagem = {
  tom: TomMensagem;
  titulo: string;
  apoio?: string;
  valor?: string;
  avatar?: DadosAvatar;
};

/** Nome de quem está no resultado: pela `ordem` (que leva quem já saiu), senão pelos jogadores. */
function nomeDe(r: RetratoJogo, resultado: Resultado, id: string): string {
  return (
    resultado.ordem.find((i) => i.participacaoId === id)?.nome ??
    r.jogadores.find((j) => j.participacaoId === id)?.nome ??
    ""
  );
}

function mensagemDo(r: RetratoJogo, tela: TelaResultado): Mensagem {
  const resultado = r.rodada?.resultado ?? null;
  if (tela.tipo === "parada" || resultado === null || resultado.tipo === "parada")
    return { tom: "parada", titulo: RODADA_PARADA };
  const nomes = resultado.vencedores.map((id) => nomeDe(r, resultado, id)).join(" × ");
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
      // D-66 (spec §6.10)
      switch (resultado.empate) {
        case "dividido":
          return {
            tom: "vitoria",
            titulo: resultado.vencedores.length > 2 ? TODOS_GANHAM : OS_DOIS_GANHAM,
            apoio: nomes,
          };
        case "ignorado":
          return { tom: "semVencedor", titulo: NINGUEM_VENCEU };
        case "desempatado":
          return { tom: "empate", titulo: EMPATE };
        default:
          return { tom: "empate", titulo: EMPATE, apoio: apoioEmpate(nomes) };
      }
  }
}

type MeuBotao = { estado: EstadoBotao; rotulo?: string; ms: number | null };

/** O meu botão no resultado (spec §6.10, D-26, D-66); `null` se eu não estava na rodada. */
function meuBotao(r: RetratoJogo, tela: TelaResultado): MeuBotao | null {
  const eu = r.eu;
  const rodada = r.rodada;
  if (eu === null || rodada === null || !rodada.escalados.includes(eu)) return null;
  const resultado = rodada.resultado;
  const item = resultado?.ordem.find((i) => i.participacaoId === eu);
  const resposta = rodada.respostas[eu];
  const situacao = item?.situacao ?? resposta?.tipo ?? "naoApertou";
  const ms = item?.ms ?? (resposta?.tipo === "tempo" ? resposta.ms : null);

  // Na parada ninguém perde nem vence: só o que eu fiz.
  if (tela.tipo === "parada" || resultado === null || resultado.tipo === "parada")
    return { estado: situacao === "tempo" ? "apertou" : situacao, ms };
  const venci = resultado.vencedores.includes(eu);
  if (venci && (resultado.tipo === "vencedor" || resultado.empate === "dividido"))
    return { estado: "venceu", ms };
  if (venci) return { estado: "apertou", ms };
  if (situacao !== "tempo") return { estado: situacao, ms };
  const posicao = item?.posicao ?? null;
  return { estado: "perdeu", ...(posicao === null ? {} : { rotulo: perdeuNa(posicao) }), ms };
}

function linhaDaOrdem(i: ItemOrdemVisivel, eu: string | null): ItemLista {
  const detalhe =
    i.situacao === "queimou" ? QUEIMOU : i.situacao === "naoApertou" ? NAO_APERTOU : undefined;
  return {
    id: i.participacaoId,
    nome: i.nome,
    avatar: i.avatar,
    ...(i.posicao === null ? {} : { posicao: posicaoN(i.posicao) }),
    ...(detalhe === undefined ? {} : { detalhe }),
    // só o que o retrato traz: o do vencedor e o meu (D-26)
    ...(i.ms === null ? {} : { valor: emSegundos(i.ms) }),
    destaque: i.participacaoId === eu,
  };
}

/** Vale a pausa: um resultado (nunca a parada) visto ao vivo nesta conexão e ainda não revelado. */
function pausaPendente(codigo: string, tela: TelaResultado): boolean {
  return (
    tela.tipo === "resultado" && tela.revelar && !memoriaDe(codigo).reveladas.has(tela.rodadaId)
  );
}

/**
 * O fim da rodada no celular (spec §6.10): a revelação, a mensagem, o meu botão, o meu tempo e
 * a ordem de chegada. O início da pausa mora na memória da página, não aqui: um retrato novo ou
 * uma remontagem no meio dela não a reinicia, e o som e o confete saem uma vez só.
 */
export function ModuloResultado({
  codigo,
  retrato,
  tela,
  tocar,
  confeteExtra,
}: {
  codigo: string;
  retrato: RetratoJogo;
  tela: TelaResultado;
  tocar(som: Som): void;
  /** Sobe a cada confete pedido pelos efeitos (a virada para `dividido`, D-66). */
  confeteExtra: number;
}) {
  const id = tela.rodadaId;
  const [emPausa, setEmPausa] = useState(() => pausaPendente(codigo, tela));
  const [confetesDaRevelacao, setConfetesDaRevelacao] = useState(0);
  // o timer da pausa lê o retrato do fim dela, não o da montagem
  const atual = useRef({ retrato, tocar });
  atual.current = { retrato, tocar };

  useEffect(() => {
    if (!emPausa) return;
    const memoria = memoriaDe(codigo);
    const pausa = lerSonda()?.pausaRevelacaoMs ?? PAUSA_REVELACAO_MS;
    let inicio = memoria.inicioRevelacao.get(id);
    if (inicio === undefined) {
      inicio = performance.now();
      memoria.inicioRevelacao.set(id, inicio);
    }
    const restante = Math.max(0, inicio + pausa - performance.now());
    const espera = setTimeout(() => {
      setEmPausa(false);
      if (memoria.reveladas.has(id)) return;
      // antes do som e do confete: nada se repete numa remontagem
      memoria.reveladas.add(id);
      const r = atual.current.retrato;
      const resultado = r.rodada?.id === id ? r.rodada.resultado : null;
      if (resultado?.tipo !== "vencedor") return;
      setConfetesDaRevelacao((n) => n + 1);
      if (r.eu !== null && resultado.vencedores.includes(r.eu)) atual.current.tocar("ganhou");
    }, restante);
    return () => clearTimeout(espera);
  }, [emPausa, codigo, id]);

  const rodada = retrato.rodada;
  const confete = rodada?.estado !== "emAndamento" && (
    <Confete disparo={confeteExtra + confetesDaRevelacao} />
  );
  const titulo = rodadaN(rodada?.numero ?? 0);

  // o confete fica sempre no mesmo lugar da árvore: sair da pausa não o remonta
  if (emPausa) {
    return (
      <>
        <Bloco titulo={titulo}>
          <DisplayMensagem tom="aguardando" titulo={E_O_VENCEDOR} />
        </Bloco>
        {confete}
      </>
    );
  }

  const mensagem = mensagemDo(retrato, tela);
  const botao = meuBotao(retrato, tela);
  return (
    <>
      <Bloco titulo={titulo}>
        {tela.tipo === "resultado" && tela.escaladoParaProxima && (
          <Aviso tipo="info" texto={ESCALADO_PROXIMA} />
        )}
        <DisplayMensagem {...mensagem} />
        {botao !== null && (
          <>
            <BotaoRodada
              estado={botao.estado}
              {...(botao.rotulo === undefined ? {} : { rotulo: botao.rotulo })}
            />
            <DisplayNumero rotulo={MEU_TEMPO} casas={CASAS_TEMPO} valor={emSegundos(botao.ms)} />
          </>
        )}
        <DisplayLista
          rotulo={ORDEM_DE_CHEGADA}
          itens={(rodada?.resultado?.ordem ?? []).map((i) => linhaDaOrdem(i, retrato.eu))}
          vazio={SEM_ORDEM}
        />
      </Bloco>
      {confete}
    </>
  );
}

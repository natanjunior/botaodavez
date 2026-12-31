import type { Retrato, RodadaVisivel } from "@bdv/domain";
import { type Ref, useId, useLayoutEffect, useRef, useState } from "react";
import type { Som } from "../aparelho/sons.ts";
import { Aviso } from "../componentes/Aviso.tsx";
import { BotaoRodada, type EstadoBotao } from "../componentes/BotaoRodada.tsx";
import { DisplayNumero, Moldura } from "../componentes/Display.tsx";
import { DisplayLista } from "../componentes/DisplayLista.tsx";
import { DisplayMensagem } from "../componentes/DisplayMensagem.tsx";
import { frase, useAnuncio } from "../componentes/useAnuncio.ts";
import type { Jogo } from "../conexao/useJogo.ts";
import { Confete } from "./Confete.tsx";
import { type DisplayDoCard, displayDoMomento, type TelaDoCard } from "./displayDoMomento.ts";
import { emSegundos, nomesDosEscalados } from "./formato.ts";
import { type MemoriaJogo, memoriaDe } from "./memoriaDaPagina.ts";
import type { RetratoJogo } from "./telaDoJogador.ts";
import {
  ESCALADO_PROXIMA,
  FORA_DESTA,
  FORA_DESTA_APOIO,
  MEU_TEMPO,
  ORDEM_DE_CHEGADA,
  SEM_ORDEM,
  SEM_VENCEDOR_AINDA,
  ULTIMO_VENCEDOR,
} from "./textos.ts";
import { useRevelacao } from "./useRevelacao.ts";
import { type RodadaDoJogador, useRodadaJogador } from "./useRodadaJogador.ts";
import "./CardRodada.css";

/** O retrato `jogo` de quem está numa rodada: com rodada e com `eu`. */
export type RetratoNaRodada = Extract<Retrato, { tipo: "jogo" }> & {
  eu: string;
  rodada: RodadaVisivel;
};

/** `"10,000"` (o limite do verde) cabe em 5 casas. */
const CASAS_TEMPO = 5;

function MeuTempo({ valor }: { valor: string }) {
  return <DisplayNumero rotulo={MEU_TEMPO} casas={CASAS_TEMPO} valor={valor} />;
}

type JogoDoCard = Pick<Jogo, "enviar" | "ultimaRecusa" | "conexaoN">;
type MotorPublicado = RodadaDoJogador & { rodadaId: string };
type PausaPublicada = { rodadaId: string; emPausa: boolean };

function naRodada(r: RetratoJogo): r is RetratoNaRodada {
  return r.rodada !== null && r.eu !== null;
}

/**
 * A lógica da rodada em que eu jogo, sem desenho (spec R1 §6.1). Montado com `key={rodada.id}`:
 * uma rodada nova recomeça a trava do primeiro toque e os timers do `useRodadaJogador`, sem
 * remontar o botão, que mora no `CardRodada`.
 */
function MotorDaRodada(p: {
  codigo: string;
  retrato: RetratoNaRodada;
  foraDesta: boolean;
  jogo: JogoDoCard;
  tocar(som: Som): void;
  publicar(m: MotorPublicado | null): void;
}) {
  const { estado, tempoMs, apertar } = useRodadaJogador({
    codigo: p.codigo,
    rodada: p.retrato.rodada,
    eu: p.retrato.eu,
    conexaoN: p.jogo.conexaoN,
    foraDesta: p.foraDesta,
    enviar: p.jogo.enviar,
    ultimaRecusa: p.jogo.ultimaRecusa,
    tocar: p.tocar,
  });
  const rodadaId = p.retrato.rodada.id;
  const { publicar } = p;
  // de layout: o estado chega ao botão no mesmo commit, antes de pintar
  useLayoutEffect(() => {
    publicar({ rodadaId, estado, tempoMs, apertar });
  }, [publicar, rodadaId, estado, tempoMs, apertar]);
  useLayoutEffect(() => () => publicar(null), [publicar]);
  return null;
}

/** A pausa da revelação (D-57) do `useRevelacao`, sem desenho; `key={rodadaId}`. */
function MotorDaRevelacao(p: {
  memoria: MemoriaJogo;
  rodadaId: string;
  comPausa: boolean;
  aoRevelar(): void;
  publicar(r: PausaPublicada): void;
}) {
  const { emPausa } = useRevelacao({
    memoria: p.memoria,
    rodadaId: p.rodadaId,
    comPausa: p.comPausa,
    aoRevelar: p.aoRevelar,
  });
  const { publicar, rodadaId } = p;
  useLayoutEffect(() => {
    publicar({ rodadaId, emPausa });
  }, [publicar, rodadaId, emPausa]);
  return null;
}

/** Quem vai disputar, numa linha no vidro (spec R2 5.5), anunciado como as outras mensagens. */
function Confronto({ texto }: { texto: string }) {
  const anuncio = useAnuncio(frase([texto]));
  return (
    <Moldura largo>
      <span className="sr-only" role="status">
        {anuncio}
      </span>
      <p className="card-rodada-confronto" aria-hidden="true">
        {texto}
      </p>
    </Moldura>
  );
}

/** O display principal do momento, embaixo do botão (spec R1 §7.4). */
function Display({ display, retrato }: { display: DisplayDoCard; retrato: RetratoJogo }) {
  switch (display.tipo) {
    case "ultimoVencedor":
      return (
        <DisplayLista
          rotulo={ULTIMO_VENCEDOR}
          itens={retrato.ultimosVencedores.map((v) => ({
            id: v.participacaoId,
            nome: v.nome,
            avatar: v.avatar,
            valor: emSegundos(v.ms),
            destaque: v.participacaoId === retrato.eu,
          }))}
          vazio={SEM_VENCEDOR_AINDA}
        />
      );
    case "confronto":
      if (display.destaque !== null)
        return (
          <DisplayMensagem
            tom="aviso"
            titulo={display.destaque}
            {...(display.texto === null ? {} : { apoio: display.texto })}
          />
        );
      return display.texto === null ? null : <Confronto texto={display.texto} />;
    case "foraDesta":
      return <DisplayMensagem tom="aguardando" titulo={FORA_DESTA} apoio={FORA_DESTA_APOIO} />;
    case "assistindo":
      // CEN-30: só "já respondeu", sem tempo nem o tipo da resposta
      return (
        <DisplayLista
          rotulo={nomesDosEscalados(retrato)}
          itens={display.linhas.map((l) => ({
            id: l.id,
            nome: l.nome,
            sinal: l.respondeu ? "apertou" : "aguardando",
          }))}
          vazio={SEM_ORDEM}
        />
      );
    case "revelacao":
      return <DisplayMensagem tom="aguardando" titulo={display.texto} />;
    case "resultado":
      return (
        <>
          {display.painel !== null && <DisplayMensagem {...display.painel} />}
          {display.meuTempo !== null && <MeuTempo valor={display.meuTempo} />}
          <DisplayLista rotulo={ORDEM_DE_CHEGADA} itens={display.ordem} vazio={SEM_ORDEM} />
        </>
      );
  }
}

/**
 * O card da rodada do celular (spec R1 §6.1, §7.4): título, **um** `BotaoRodada` e o display
 * embaixo. Montado uma vez enquanto a pessoa está no jogo: os momentos mudam só o estado do botão
 * e o display, e o nó do botão nunca troca (J-05). A lógica mora nos motores, que não desenham.
 */
export function CardRodada(p: {
  codigo: string;
  tela: TelaDoCard;
  retrato: RetratoJogo;
  jogo: JogoDoCard;
  tocar(som: Som): void;
  confeteExtra: number;
  /** O título do card, para o foco devolvido do celular (D-95). */
  refTitulo?: Ref<HTMLHeadingElement>;
}) {
  const { codigo, tela, retrato, jogo, tocar, confeteExtra, refTitulo } = p;
  const idTitulo = useId();
  const secao = useRef<HTMLElement>(null);
  const memoria = memoriaDe(codigo);
  const [motor, setMotor] = useState<MotorPublicado | null>(null);
  const [pausa, setPausa] = useState<PausaPublicada | null>(null);
  const [confetesDaRevelacao, setConfetesDaRevelacao] = useState(0);

  // Recarregou depois de apertar: o servidor já tem a minha resposta, então não é "fora desta"
  // (o `ModuloRodada` de hoje só mostrava a mensagem sem resposta minha, §6.4 regra 1). O
  // `naoApertou` não conta: é o que a própria página recém-aberta manda (T6), e a tela continua
  // "Você ficou fora desta rodada" (§6.4, §7.4, CEN-68).
  const eu = retrato.eu;
  const minha = eu !== null ? retrato.rodada?.respostas[eu] : undefined;
  const respondida = tela.tipo === "rodada" && minha !== undefined && minha.tipo !== "naoApertou";
  const telaDoCard: TelaDoCard =
    tela.tipo === "rodada" && tela.foraDesta && respondida ? { ...tela, foraDesta: false } : tela;

  // A pausa da D-57: o que o motor publicou desta rodada; antes disso, a mesma conta do
  // `useRevelacao`, para o resultado não piscar no primeiro commit.
  const comPausa = tela.tipo === "resultado" && tela.revelar;
  const idFim = tela.tipo === "resultado" || tela.tipo === "parada" ? tela.rodadaId : null;
  const revelando =
    tela.tipo === "resultado" &&
    (pausa?.rodadaId === tela.rodadaId
      ? pausa.emPausa
      : comPausa && !memoria.reveladas.has(tela.rodadaId));

  const momento = displayDoMomento({ tela: telaDoCard, retrato, revelando });
  const botao = momento.botao;
  const doMotor = motor !== null && tela.tipo === "rodada" && motor.rodadaId === tela.rodadaId;
  const estado: EstadoBotao =
    botao.tipo === "fixo" ? botao.estado : doMotor ? motor.estado : "espera";
  const rotulo = botao.tipo === "fixo" ? botao.rotulo : undefined;
  const onApertar = botao.tipo === "rodada" && doMotor ? motor.apertar : undefined;

  // Ao ser escalado e ao começar a rodada, o foco vai ao botão (§6.13); se ele estiver fora da
  // tela, o navegador rola até ele
  const chaveFoco =
    tela.tipo === "escalado"
      ? "escalado"
      : tela.tipo === "rodada"
        ? `rodada:${tela.rodadaId}`
        : null;
  useLayoutEffect(() => {
    if (chaveFoco === null) return;
    secao.current?.querySelector<HTMLButtonElement>("button.botao-rodada")?.focus();
  }, [chaveFoco]);

  function aoRevelar() {
    // lê o retrato do fim da pausa: o `useRevelacao` chama o callback do render mais novo
    const resultado = retrato.rodada?.id === idFim ? retrato.rodada.resultado : null;
    if (resultado?.tipo !== "vencedor") return;
    setConfetesDaRevelacao((n) => n + 1);
    if (eu !== null && resultado.vencedores.includes(eu)) tocar("ganhou");
  }

  return (
    <>
      <section ref={secao} className="bloco card-rodada" aria-labelledby={idTitulo}>
        <h2 ref={refTitulo} id={idTitulo} className="card-rodada-titulo" tabIndex={-1}>
          {momento.titulo}
        </h2>
        <BotaoRodada
          estado={estado}
          {...(rotulo === undefined ? {} : { rotulo })}
          {...(onApertar === undefined ? {} : { onApertar })}
        />
        <div className="card-rodada-display">
          {/* primeiro item, acima do painel, como na main */}
          {momento.escaladoParaProxima && <Aviso tipo="info" texto={ESCALADO_PROXIMA} />}
          <Display display={momento.display} retrato={retrato} />
          {/* na rodada o tempo é o do motor, que ainda não voltou do servidor */}
          {tela.tipo === "rodada" && (
            <MeuTempo valor={emSegundos(doMotor ? motor.tempoMs : null)} />
          )}
        </div>
      </section>
      {tela.tipo === "rodada" && naRodada(retrato) && (
        <MotorDaRodada
          key={retrato.rodada.id}
          codigo={codigo}
          retrato={retrato}
          foraDesta={tela.foraDesta}
          jogo={jogo}
          tocar={tocar}
          publicar={setMotor}
        />
      )}
      {idFim !== null && (
        <MotorDaRevelacao
          key={idFim}
          memoria={memoria}
          rodadaId={idFim}
          comPausa={comPausa}
          aoRevelar={aoRevelar}
          publicar={setPausa}
        />
      )}
      {/* o confete fica sempre no mesmo lugar da árvore: sair da pausa não o remonta */}
      <Confete disparo={confeteExtra + confetesDaRevelacao} />
    </>
  );
}

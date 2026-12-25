import type { ItemOrdemVisivel, MensagemCliente } from "@bdv/domain";
import { type ReactNode, type RefObject, useId, useLayoutEffect, useRef } from "react";
import { Aviso } from "../componentes/Aviso.tsx";
import { Bloco } from "../componentes/Bloco.tsx";
import { DisplayLista, type ItemLista } from "../componentes/DisplayLista.tsx";
import { DisplayMensagem } from "../componentes/DisplayMensagem.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import { emSegundos } from "../jogador/formato.ts";
import { NAO_APERTOU, ORDEM_DE_CHEGADA, posicaoN, QUEIMOU, SEM_ORDEM } from "../jogador/textos.ts";
import type { EscaladoNaRodada, VistaMesa } from "./mesaDoOrganizador.ts";
import {
  ATALHO_ESC,
  ATALHO_ESPACO,
  aguardandoOffline,
  DESEMPATAR,
  ESCALADOS,
  ESCALE_QUEM,
  JOGAR,
  JOGAR_OUTRA_VEZ,
  PARAR,
  TROCAR_JOGADORES,
} from "./textos.ts";
import type { Escalacao } from "./useEscalacao.ts";

export type Afundada = "jogar" | "parar" | null;

function itemEscalado({ id, nome, avatar, sinal }: EscaladoNaRodada): ItemLista {
  return { id, nome, avatar, sinal };
}

/** Todos com o tempo (D-26: a mesa vê tudo); QUEIMOU e NÃO APERTOU por último, no detalhe. */
function itemDaOrdem(i: ItemOrdemVisivel): ItemLista {
  const detalhe =
    i.situacao === "queimou" ? QUEIMOU : i.situacao === "naoApertou" ? NAO_APERTOU : undefined;
  return {
    id: i.participacaoId,
    nome: i.nome,
    avatar: i.avatar,
    ...(i.posicao === null ? {} : { posicao: posicaoN(i.posicao) }),
    ...(detalhe === undefined ? {} : { detalhe }),
    ...(i.ms === null ? {} : { valor: emSegundos(i.ms) }),
  };
}

/** A tecla grande com o atalho impresso ao lado (e o `aria-keyshortcuts` na tecla). */
function ComAtalho({ atalho, children }: { atalho: string; children: ReactNode }) {
  return (
    <div className="rodada-tecla">
      <div className="rodada-tecla-corpo">{children}</div>
      <kbd className="rodada-atalho">{atalho}</kbd>
    </div>
  );
}

/**
 * RODADA, o módulo master (spec §6.6; CEN-20..24, 36, 38..49): o que a `VistaMesa` decide,
 * desenhado com as peças da E1. Livre: ESCALADOS e JOGAR (com JOGAR SEM). Em andamento: os sinais,
 * PARAR e FECHAR SEM. Resultado ou parada: a mensagem, a ordem com os tempos, JOGAR OUTRA VEZ e
 * TROCAR JOGADORES. Empate pendente (fora da rodada): DESEMPATAR e OS DOIS GANHAM.
 *
 * Quando a tecla focada some com o retrato novo (JOGAR que vira PARAR, FECHAR SEM de quem
 * respondeu, DESEMPATAR), o foco vai para a tecla grande do momento, antes de o `BlocoJogadores`
 * puxá-lo para a lista. Com o empate pendente, JOGAR OUTRA VEZ não recebe esse foco (descartaria o
 * empate num Enter): vai o título do bloco.
 */
export function BlocoRodada({
  vista,
  comandar,
  escalar,
  aoTrocarJogadores,
  teclaJogar,
  teclaParar,
  afundada,
}: {
  vista: VistaMesa;
  comandar(m: MensagemCliente): boolean;
  escalar: Escalacao;
  /** TROCAR JOGADORES: a `TelaMesa` limpa a escalação e leva o foco à lista (D-74). */
  aoTrocarJogadores(): void;
  teclaJogar: RefObject<HTMLButtonElement | null>;
  teclaParar: RefObject<HTMLButtonElement | null>;
  afundada: Afundada;
}) {
  const { fase, jogar, parar, resultado, empate, semConexao } = vista;
  const idConsequencia = useId();
  /** A última tecla focada aqui dentro. */
  const focado = useRef<Element | null>(null);
  const involucro = useRef<HTMLDivElement>(null);
  const semConexaoMotivo = semConexao ?? undefined;

  // biome-ignore lint/correctness/useExhaustiveDependencies: roda a cada retrato (`vista`)
  useLayoutEffect(() => {
    const ultimo = focado.current;
    if (ultimo === null || ultimo.isConnected) return;
    if (document.activeElement !== document.body && document.activeElement !== null) return;
    focado.current = null;
    // Com o empate pendente, a tecla laranja descarta o empate (D-75): um Espaço ou Enter nela,
    // posta em foco pelo app, não pode decidir isso. Aí o foco vai ao título do bloco.
    const laranja = jogar.consequencia === null ? teclaJogar.current : null;
    const destino = teclaParar.current ?? laranja;
    if (destino !== null) {
      destino.focus();
      return;
    }
    const titulo = involucro.current?.querySelector<HTMLElement>(".bloco-titulo");
    if (titulo) {
      titulo.tabIndex = -1;
      titulo.focus();
    }
  }, [vista]);

  const jogarSem = () => {
    const sem = jogar.semQuem;
    if (sem === null) return;
    // Um par: a escalação sem quem está fora (o mesmo rascunho dos JOGADORES) e, se saiu, o jogar.
    if (escalar.trocar(sem.ids)) comandar({ tipo: "jogar" });
  };

  const teclasDoEmpate = empate !== null && fase !== "emAndamento" && (
    <>
      {empate.voltouAPendente !== null && <Aviso tipo="info" texto={empate.voltouAPendente} />}
      <div className="rodada-teclas">
        <Tecla
          motivo={empate.desempatar.motivo ?? undefined}
          onClick={() => comandar({ tipo: "desempatar" })}
        >
          {DESEMPATAR}
        </Tecla>
        <Tecla motivo={semConexaoMotivo} onClick={() => comandar({ tipo: "dividirEmpate" })}>
          {empate.dividir}
        </Tecla>
      </div>
    </>
  );

  const teclaLaranja = jogar.aparece && (
    <>
      {jogar.semQuem !== null && jogar.motivo !== null && (
        <Aviso
          tipo="alerta"
          texto={jogar.motivo}
          acao={
            <Tecla motivo={semConexaoMotivo} onClick={jogarSem}>
              {jogar.semQuem.tecla}
            </Tecla>
          }
        />
      )}
      <div className="rodada-teclas">
        <ComAtalho atalho={ATALHO_ESPACO}>
          <Tecla
            ref={teclaJogar}
            cor="laranja"
            altura="g"
            aria-keyshortcuts="Space"
            pressionada={afundada === "jogar"}
            motivo={jogar.motivo ?? undefined}
            aria-describedby={jogar.consequencia === null ? undefined : idConsequencia}
            onClick={() => comandar({ tipo: "jogar" })}
          >
            {jogar.outraVez ? JOGAR_OUTRA_VEZ : JOGAR}
          </Tecla>
          {jogar.consequencia !== null && (
            <p id={idConsequencia} className="rodada-consequencia">
              {jogar.consequencia}
            </p>
          )}
        </ComAtalho>
        {jogar.outraVez && (
          <Tecla cor="cinzaClara" motivo={semConexaoMotivo} onClick={aoTrocarJogadores}>
            {TROCAR_JOGADORES}
          </Tecla>
        )}
      </div>
    </>
  );

  let corpo: ReactNode;
  if (fase === "emAndamento") {
    corpo = (
      <>
        <DisplayLista rotulo={ESCALADOS} itens={vista.escalados.map(itemEscalado)} vazio="" />
        {parar.aparece && (
          <div className="rodada-teclas">
            <ComAtalho atalho={ATALHO_ESC}>
              <Tecla
                ref={teclaParar}
                altura="g"
                aria-keyshortcuts="Escape"
                pressionada={afundada === "parar"}
                motivo={parar.motivo ?? undefined}
                onClick={() => comandar({ tipo: "parar" })}
              >
                {PARAR}
              </Tecla>
            </ComAtalho>
          </div>
        )}
        {vista.aguardando.map((a) => (
          <Aviso
            key={a.id}
            tipo="alerta"
            texto={aguardandoOffline(a.nome)}
            acao={
              <Tecla
                motivo={semConexaoMotivo}
                onClick={() => comandar({ tipo: "fecharSem", participacaoId: a.id })}
              >
                {a.tecla}
              </Tecla>
            }
          />
        ))}
      </>
    );
  } else if (resultado !== null) {
    corpo = (
      <>
        <DisplayMensagem
          tom={resultado.tom}
          titulo={resultado.titulo}
          {...(resultado.apoio === null ? {} : { apoio: resultado.apoio })}
          {...(resultado.valor === null ? {} : { valor: resultado.valor })}
          {...(resultado.avatar === null ? {} : { avatar: resultado.avatar })}
        />
        <DisplayLista
          rotulo={ORDEM_DE_CHEGADA}
          itens={resultado.ordem.map(itemDaOrdem)}
          vazio={SEM_ORDEM}
        />
        {teclasDoEmpate}
        {teclaLaranja}
      </>
    );
  } else {
    corpo = (
      <>
        <DisplayLista
          rotulo={ESCALADOS}
          itens={vista.escalados.map(itemEscalado)}
          vazio={ESCALE_QUEM}
        />
        {teclasDoEmpate}
        {teclaLaranja}
      </>
    );
  }

  return (
    // Só observa o foco das teclas de dentro (o `focusin` sobe até aqui); não é interativo.
    // biome-ignore lint/a11y/noStaticElementInteractions: o invólucro só anota a tecla focada
    <div
      ref={involucro}
      className="rodada"
      onFocus={(evento) => {
        focado.current = evento.target;
      }}
    >
      <Bloco titulo={vista.titulo}>
        <div className="rodada-corpo">{corpo}</div>
      </Bloco>
    </div>
  );
}

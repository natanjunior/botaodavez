import type { MensagemCliente } from "@bdv/domain";
import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import { Bloco } from "../componentes/Bloco.tsx";
import { Confirmacao } from "../componentes/Confirmacao.tsx";
import { DisplayLista } from "../componentes/DisplayLista.tsx";
import { focar } from "../componentes/foco.ts";
import { LinhaAcao, ListaAcoes } from "../componentes/LinhaAcao.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import { useFocoDevolvido } from "../jogador/useFocoDevolvido.ts";
import { ID_TITULO_JOGADORES } from "./ids.ts";
import type { FaseMesa, LinhaJogador } from "./mesaDoOrganizador.ts";
import {
  COLUNAS_JOGADORES,
  comNome,
  consequenciaDeTirar,
  ESCALADO_TECLA,
  escalarNome,
  JOGADORES,
  PROXIMA_RODADA_ROTULO,
  perguntaTirar,
  SEM_JOGADORES,
  TECLA_ESCALAR,
  TIRAR,
  TIRAR_DO_JOGO,
} from "./textos.ts";
import type { Escalacao } from "./useEscalacao.ts";
import "./bloco-jogadores.css";

/**
 * JOGADORES (CEN-18, 19, 65, 66; R1 §7.5): presença com o "visto por último", ESCALAR numa tecla
 * só de alternância (`aria-pressed`, nome acessível fixo "ESCALAR Ana"; afundada, "✓ ESCALADO",
 * sem verde) pelo rascunho do `useEscalacao` (a tela desenha o retrato), e TIRAR DO JOGO discreto
 * com a janela TIRAR. Durante a rodada, a escalação vale para a PRÓXIMA RODADA (DO-19). O título
 * (`ID_TITULO_JOGADORES`) recebe o foco do TROCAR JOGADORES (N10); o invólucro `role="group"`, o
 * da linha focada que some e o de depois de TIRAR (E5 T12). Depois de um ACEITAR (`aceito`), o
 * foco vai à `ESCALAR <nome>` da linha nova, no retrato em que ela aparecer.
 */
export function BlocoJogadores({
  fase,
  linhas,
  escalar,
  comandar,
  semConexao,
  listaRef,
  aceito,
}: {
  /** A fase da mesa: durante a rodada, a escalação vale para a próxima (DO-19). */
  fase: FaseMesa;
  linhas: readonly LinhaJogador[];
  escalar: Escalacao;
  comandar(m: MensagemCliente): boolean;
  semConexao: string | null;
  listaRef: RefObject<HTMLDivElement | null>;
  /** O id de quem acabou de ser aceito e ainda não recebeu o foco; o bloco zera ao atender. */
  aceito: RefObject<string | null>;
}) {
  const bloco = useRef<HTMLDivElement>(null);
  /** A linha da janela TIRAR aberta. */
  const [aTirar, setATirar] = useState<LinhaJogador | null>(null);
  // `linhas` é nova a cada retrato: o efeito roda a cada um (a `chave` do plano é o retrato).
  useFocoDevolvido({ lista: listaRef, titulo: bloco, chave: linhas });
  // Depois do `useFocoDevolvido`, que leva o foco perdido à lista enquanto a linha não chega.
  useLayoutEffect(() => {
    const posicao = linhas.findIndex((linha) => linha.id === aceito.current);
    if (posicao === -1) return;
    aceito.current = null;
    // Quem já foi para outra tecla fica onde está.
    const focado = document.activeElement;
    if (focado !== null && focado !== document.body && focado !== listaRef.current) return;
    // A `LinhaAcao` não aceita `ref`: a primeira tecla da linha, na ordem de `linhas`.
    focar(listaRef.current?.querySelectorAll("li")[posicao]?.querySelector("button"));
  }, [linhas, aceito, listaRef]);
  const motivo = semConexao ?? undefined;

  return (
    <div ref={bloco}>
      <Bloco titulo={JOGADORES} idTitulo={ID_TITULO_JOGADORES}>
        {/* `role="group"`: um `<div>` sem papel não pode levar `aria-label`; `<fieldset>` é de formulário */}
        {/* biome-ignore lint/a11y/useSemanticElements: um grupo que só recebe o foco devolvido, sem campos */}
        <div
          role="group"
          tabIndex={-1}
          ref={listaRef}
          aria-label={JOGADORES}
          className="organizador-lista"
        >
          {linhas.length > 0 ? (
            <ListaAcoes
              rotulo={JOGADORES}
              colunas={
                fase === "emAndamento"
                  ? [COLUNAS_JOGADORES[0], PROXIMA_RODADA_ROTULO, COLUNAS_JOGADORES[2]]
                  : COLUNAS_JOGADORES
              }
            >
              {linhas.map((linha) => (
                <LinhaAcao
                  key={linha.id}
                  item={{
                    id: linha.id,
                    nome: linha.nome,
                    avatar: linha.avatar,
                    sinal: linha.presenca,
                    ...(linha.detalhe === null ? {} : { detalhe: linha.detalhe }),
                  }}
                  acoes={
                    <>
                      <Tecla
                        cor="cinzaClara"
                        altura="p"
                        className="jogador-escalar"
                        pressionada={linha.escalado}
                        aria-pressed={linha.escalado}
                        motivo={motivo}
                        onClick={() => escalar.mudar(linha.id, !linha.escalado)}
                      >
                        {/* O nome fica ESCALAR <nome> nos dois estados (o estado é o aria-pressed),
                            pelo conteúdo e não por aria-label: o texto à vista muda para ✓ ESCALADO
                            e um aria-label diferente dele seria um nome que não está na tela */}
                        <span aria-hidden="true">
                          {linha.escalado ? ESCALADO_TECLA : TECLA_ESCALAR}
                        </span>
                        <span className="jogador-escalar-nome">{escalarNome(linha.nome)}</span>
                      </Tecla>
                      <button
                        type="button"
                        className="jogador-tirar"
                        aria-label={comNome(TIRAR_DO_JOGO, linha.nome)}
                        aria-disabled={motivo === undefined ? undefined : true}
                        onClick={() => {
                          if (motivo === undefined) setATirar(linha);
                        }}
                      >
                        {TIRAR_DO_JOGO}
                      </button>
                    </>
                  }
                />
              ))}
            </ListaAcoes>
          ) : (
            <DisplayLista rotulo={JOGADORES} itens={[]} vazio={SEM_JOGADORES} />
          )}
        </div>
      </Bloco>
      {aTirar !== null && (
        <Confirmacao
          aberta
          onFechar={() => setATirar(null)}
          titulo={perguntaTirar(aTirar.nome)}
          consequencia={consequenciaDeTirar(aTirar.nome)}
          textoConfirmar={TIRAR}
          onConfirmar={() => comandar({ tipo: "tirarDoJogo", participacaoId: aTirar.id })}
          // a lixeira de quem saiu ainda está lá até o retrato: um Enter nela reabriria a janela
          focoAoConfirmar={() => listaRef.current}
        />
      )}
    </div>
  );
}

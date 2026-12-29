import type { MensagemCliente } from "@bdv/domain";
import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import { AcaoEstado } from "../componentes/AcaoEstado.tsx";
import { Bloco } from "../componentes/Bloco.tsx";
import { Confirmacao } from "../componentes/Confirmacao.tsx";
import { DisplayLista } from "../componentes/DisplayLista.tsx";
import { LinhaAcao, ListaAcoes } from "../componentes/LinhaAcao.tsx";
import { TeclaIcone } from "../componentes/TeclaIcone.tsx";
import { useFocoDevolvido } from "../jogador/useFocoDevolvido.ts";
import { ID_TITULO_JOGADORES } from "./ids.ts";
import type { FaseMesa, LinhaJogador } from "./mesaDoOrganizador.ts";
import {
  COLUNAS_JOGADORES,
  consequenciaDeTirar,
  ESCALAR,
  JOGADORES,
  perguntaTirar,
  SEM_JOGADORES,
  TIRAR,
  tirarDoJogo,
} from "./textos.ts";
import type { Escalacao } from "./useEscalacao.ts";
import "./bloco-jogadores.css";

/**
 * JOGADORES (CEN-18, 19, 65, 66): presença com o "visto por último", ESCALAR/REMOVER pelo
 * rascunho do `useEscalacao` (a tela desenha o retrato) e a lixeira com a janela TIRAR. O
 * invólucro `role="group"` recebe o foco quando a linha focada some e no TROCAR JOGADORES (D-74):
 * a `ListaAcoes` e o `DisplayLista` não aceitam `ref` nem `tabIndex`; e depois de TIRAR (E5 T12),
 * em vez de voltar à lixeira de quem saiu. Depois de um ACEITAR
 * (`aceito`), o foco vai à `ESCALAR <nome>` da linha nova, no retrato em que ela aparecer.
 */
export function BlocoJogadores({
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
    listaRef.current?.querySelectorAll("li")[posicao]?.querySelector("button")?.focus();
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
            <ListaAcoes rotulo={JOGADORES} colunas={COLUNAS_JOGADORES}>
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
                      <AcaoEstado
                        {...ESCALAR}
                        contexto={linha.nome}
                        ligado={linha.escalado}
                        motivo={motivo}
                        onMudar={(ligado) => escalar.mudar(linha.id, ligado)}
                      />
                      <TeclaIcone
                        icone="remover"
                        cor="cinzaClara"
                        rotulo={tirarDoJogo(linha.nome)}
                        motivo={motivo}
                        onClick={() => setATirar(linha)}
                      />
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

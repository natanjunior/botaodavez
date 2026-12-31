import type { ItemOrdemVisivel, MensagemCliente } from "@bdv/domain";
import { type ReactNode, useEffect, useId, useLayoutEffect, useRef } from "react";
import { Aviso } from "../componentes/Aviso.tsx";
import { Bloco } from "../componentes/Bloco.tsx";
import { DisplayLista, type ItemLista } from "../componentes/DisplayLista.tsx";
import { DisplayMensagem } from "../componentes/DisplayMensagem.tsx";
import { Icone } from "../componentes/Icone.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import { emSegundos } from "../jogador/formato.ts";
import { NAO_APERTOU, ORDEM_DE_CHEGADA, posicaoN, QUEIMOU, SEM_ORDEM } from "../jogador/textos.ts";
import { ID_TITULO_RODADA } from "./ids.ts";
import type { EscaladoNaRodada, VistaMesa } from "./mesaDoOrganizador.ts";
import {
  aguardandoOffline,
  aguardandoVolta,
  DESEMPATAR,
  ESCALADOS,
  ESCALE_QUEM,
  JOGAR,
  JOGAR_OUTRA_VEZ,
  PARAR,
  TROCAR_JOGADORES,
} from "./textos.ts";
import type { Escalacao } from "./useEscalacao.ts";
import "./bloco-rodada.css";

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

/** A fileira de teclas e, colado embaixo, o motivo da que está travada (R2 §6.5, D-100 g). */
function Fileira({
  motivo,
  idMotivo,
  justa = false,
  children,
}: {
  motivo: string | null;
  idMotivo: string;
  /** Cada tecla no tamanho do texto, e não dividindo a linha (o PARAR, como na `main`). */
  justa?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="rodada-acao">
      <div className={justa ? "rodada-fileira rodada-fileira-justa" : "rodada-fileira"}>
        {children}
      </div>
      {motivo !== null && (
        <p id={idMotivo} className="rodada-apoio">
          <Icone nome="alerta" tamanho={20} />
          <span>{motivo}</span>
        </p>
      )}
    </div>
  );
}

/** A tecla travada se descreve pelo motivo da fileira. */
function travada(motivo: string | null, idMotivo: string, consequencia?: string) {
  const descricao = [motivo === null ? null : idMotivo, consequencia].filter(Boolean).join(" ");
  return {
    ...(motivo === null ? {} : { "aria-disabled": true }),
    ...(descricao === "" ? {} : { "aria-describedby": descricao }),
  };
}

/**
 * RODADA, o módulo master (R2 §6.5; CEN-20..24, 36, 38..49). Fora da rodada: as teclas em cima
 * (o JOGAR sozinho na largura toda; depois do resultado, JOGAR OUTRA VEZ e TROCAR JOGADORES lado a
 * lado), o motivo da trava colado embaixo, e o display (ESCALADOS, ou o resultado com a ordem).
 * Em andamento, como na `main`: os sinais, PARAR e um aviso com FECHAR SEM por quem falta. Sem
 * atalhos de teclado.
 *
 * Quando a tecla focada some com o retrato novo (JOGAR que vira PARAR, PARAR que vira o resultado,
 * FECHAR SEM de quem respondeu, DESEMPATAR), o foco vai ao título do bloco, antes de o
 * `BlocoJogadores` puxá-lo para a lista: nunca a uma tecla que um segundo Enter apertaria.
 */
export function BlocoRodada({
  vista,
  comandar,
  escalar,
  aoTrocarJogadores,
  aoPassarDaTrava,
}: {
  vista: VistaMesa;
  comandar(m: MensagemCliente): boolean;
  escalar: Escalacao;
  /** TROCAR JOGADORES: a `TelaMesa` tira o resultado da tela e leva o foco a JOGADORES (N10). */
  aoTrocarJogadores(): void;
  /** A `vista.travaEm` chegou: a `TelaMesa` redesenha, para oferecer o FECHAR SEM (RN-20). */
  aoPassarDaTrava(): void;
}) {
  const { fase, jogar, parar, resultado, empate, semConexao } = vista;
  const idConsequencia = useId();
  const idMotivo = useId();
  const idMotivoEmpate = useId();
  /** A última tecla focada aqui dentro. */
  const focado = useRef<Element | null>(null);
  const semConexaoMotivo = semConexao ?? undefined;

  // A cada retrato (`vista`), e não só quando `travaEm` muda: um timer adiantado é reagendado.
  useEffect(() => {
    if (vista.travaEm === null) return;
    const espera = setTimeout(aoPassarDaTrava, vista.travaEm - Date.now());
    return () => clearTimeout(espera);
  }, [vista, aoPassarDaTrava]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: roda a cada retrato (`vista`)
  useLayoutEffect(() => {
    const ultimo = focado.current;
    if (ultimo === null || ultimo.isConnected) return;
    if (document.activeElement !== document.body && document.activeElement !== null) return;
    focado.current = null;
    // Sempre o título, nunca a tecla grande do momento (E5 T11, D-83 a): um segundo Enter ou
    // espaço numa tecla posta em foco pelo app agiria sem a pessoa ter escolhido. No PARAR, pararia
    // a rodada que acabou de começar; no JOGAR OUTRA VEZ, começaria outra (e, com o empate
    // pendente, o descartaria, D-75). Do título, o Tab leva à tecla.
    document.getElementById(ID_TITULO_RODADA)?.focus();
  }, [vista]);

  const jogarSem = () => {
    const sem = jogar.semQuem;
    if (sem === null) return;
    // Um par: a escalação sem quem está fora (o mesmo rascunho dos JOGADORES) e, se saiu, o jogar.
    if (escalar.trocar(sem.ids)) comandar({ tipo: "jogar" });
  };

  const motivoEmpate = empate === null ? null : (empate.desempatar.motivo ?? semConexao);

  // `key` por ação: o foco de quem sumiu vai ao título, nunca à tecla que ficou no lugar.
  const teclasForaDaRodada = (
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
      {empate !== null && (
        <>
          {empate.voltouAPendente !== null && <Aviso tipo="info" texto={empate.voltouAPendente} />}
          <Fileira motivo={motivoEmpate} idMotivo={idMotivoEmpate}>
            <Tecla
              key="desempatar"
              cor="laranja"
              altura="g"
              {...travada(empate.desempatar.motivo, idMotivoEmpate)}
              onClick={() => comandar({ tipo: "desempatar" })}
            >
              {DESEMPATAR}
            </Tecla>
            <Tecla
              key="dividir"
              altura="g"
              {...travada(semConexao, idMotivoEmpate)}
              onClick={() => comandar({ tipo: "dividirEmpate" })}
            >
              {empate.dividir}
            </Tecla>
          </Fileira>
        </>
      )}
      <Fileira motivo={jogar.motivo} idMotivo={idMotivo}>
        <Tecla
          key={jogar.outraVez ? "jogarOutraVez" : "jogar"}
          // com o empate pendente, a laranja é o DESEMPATAR (N12)
          cor={empate === null ? "laranja" : "preta"}
          altura="g"
          {...travada(
            jogar.motivo,
            idMotivo,
            jogar.consequencia === null ? undefined : idConsequencia,
          )}
          onClick={() => comandar({ tipo: "jogar" })}
        >
          {jogar.outraVez ? JOGAR_OUTRA_VEZ : JOGAR}
        </Tecla>
        {jogar.outraVez && (
          <Tecla
            key="trocarJogadores"
            cor="cinzaClara"
            altura="g"
            {...travada(semConexao, idMotivo)}
            onClick={aoTrocarJogadores}
          >
            {TROCAR_JOGADORES}
          </Tecla>
        )}
      </Fileira>
      {jogar.consequencia !== null && (
        <p id={idConsequencia} className="rodada-consequencia">
          {jogar.consequencia}
        </p>
      )}
    </>
  );

  let corpo: ReactNode;
  if (fase === "emAndamento") {
    corpo = (
      <>
        <DisplayLista rotulo={ESCALADOS} itens={vista.escalados.map(itemEscalado)} vazio="" />
        <Fileira motivo={parar.motivo} idMotivo={idMotivo} justa>
          <Tecla
            key="parar"
            altura="g"
            {...travada(parar.motivo, idMotivo)}
            onClick={() => comandar({ tipo: "parar" })}
          >
            {PARAR}
          </Tecla>
        </Fileira>
        {vista.aguardando.map((a) => (
          <Aviso
            key={a.id}
            tipo="alerta"
            // online sem resposta: só quem voltou de uma queda (RN-20)
            texto={
              vista.escalados.some((x) => x.id === a.id && x.sinal === "offline")
                ? aguardandoOffline(a.nome)
                : aguardandoVolta(a.nome)
            }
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
  } else {
    corpo = (
      <>
        {teclasForaDaRodada}
        {resultado === null ? (
          <DisplayLista
            rotulo={ESCALADOS}
            itens={vista.escalados.map(itemEscalado)}
            vazio={ESCALE_QUEM}
          />
        ) : (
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
          </>
        )}
      </>
    );
  }

  return (
    // Só observa o foco das teclas de dentro (o `focusin` sobe até aqui); não é interativo.
    // biome-ignore lint/a11y/noStaticElementInteractions: o invólucro só anota a tecla focada
    <div
      className="rodada"
      onFocus={(evento) => {
        focado.current = evento.target;
      }}
    >
      <Bloco titulo={vista.titulo} idTitulo={ID_TITULO_RODADA}>
        <div className="rodada-corpo">{corpo}</div>
      </Bloco>
    </div>
  );
}

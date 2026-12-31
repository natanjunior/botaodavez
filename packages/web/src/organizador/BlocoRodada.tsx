import type { ItemOrdemVisivel, MensagemCliente } from "@bdv/domain";
import { type ReactNode, type RefObject, useEffect, useId, useLayoutEffect, useRef } from "react";
import { Aviso } from "../componentes/Aviso.tsx";
import { Bloco } from "../componentes/Bloco.tsx";
import { DisplayLista, type ItemLista } from "../componentes/DisplayLista.tsx";
import { DisplayMensagem } from "../componentes/DisplayMensagem.tsx";
import { focar } from "../componentes/foco.ts";
import { Icone } from "../componentes/Icone.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../componentes/ui/tooltip.tsx";
import { emSegundos } from "../jogador/formato.ts";
import { NAO_APERTOU, ORDEM_DE_CHEGADA, posicaoN, QUEIMOU, SEM_ORDEM } from "../jogador/textos.ts";
import { ID_TITULO_RODADA } from "./ids.ts";
import type { EscaladoNaRodada, TeclaDaFileira, VistaMesa } from "./mesaDoOrganizador.ts";
import { DICA_ATALHO_ESC, DICA_ATALHO_ESPACO, ESCALADOS, ESCALE_QUEM } from "./textos.ts";
import type { Escalacao } from "./useEscalacao.ts";
import "./bloco-rodada.css";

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
    // o 1º destacado (DO-27)
    ...(i.posicao === 1 ? { destaque: true } : {}),
  };
}

/** Tela de toque não tem teclado à mão: nem dica nem `aria-keyshortcuts` (DO-16). */
function semTeclado(): boolean {
  return window.matchMedia?.("(hover: none)").matches ?? false;
}

/**
 * RODADA, o módulo master (R1 §7.5; CEN-20..24, 36, 38..49): título → fileira de duas casas
 * iguais → apoio (o motivo da trava) → o display (ESCALADOS, ou o resultado com a ordem). A
 * `VistaMesa` decide o que vai em cada casa; a ação principal do momento fica na casa 1, e PARAR
 * fica fixo na casa 2 durante toda a rodada, com a casa 1 vazia e reservada: a tecla que o
 * organizador mira nunca muda de lugar. O atalho vira dica (`Tooltip`) e `aria-keyshortcuts`,
 * só quando vale e nunca em tela de toque (D-75, O-05, DO-16).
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
  teclaJogar,
  teclaParar,
  afundada,
}: {
  vista: VistaMesa;
  comandar(m: MensagemCliente): boolean;
  escalar: Escalacao;
  /** TROCAR JOGADORES: a `TelaMesa` tira o resultado da tela e leva o foco a JOGADORES (N10). */
  aoTrocarJogadores(): void;
  /** A `vista.travaEm` chegou: a `TelaMesa` redesenha, para oferecer o FECHAR SEM (RN-20). */
  aoPassarDaTrava(): void;
  teclaJogar: RefObject<HTMLButtonElement | null>;
  teclaParar: RefObject<HTMLButtonElement | null>;
  afundada: Afundada;
}) {
  const { fase, jogar, resultado, empate, fileira, apoio } = vista;
  const idConsequencia = useId();
  const idApoio = useId();
  /** A última tecla focada aqui dentro. */
  const focado = useRef<Element | null>(null);
  const involucro = useRef<HTMLDivElement>(null);
  const toque = semTeclado();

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
    // pendente, o descartaria, D-75). Do título, o Tab leva à tecla, e o Esc continua parando.
    focar(document.getElementById(ID_TITULO_RODADA));
  }, [vista]);

  function agir(t: TeclaDaFileira) {
    switch (t.acao) {
      case "jogar":
      case "jogarOutraVez":
        comandar({ tipo: "jogar" });
        return;
      case "jogarSem":
        // Um par: a escalação sem quem está fora (o mesmo rascunho dos JOGADORES) e, se saiu, o jogar.
        if (t.ids !== undefined && escalar.trocar(t.ids)) comandar({ tipo: "jogar" });
        return;
      case "parar":
        comandar({ tipo: "parar" });
        return;
      case "fecharSem": {
        const [id] = t.ids ?? [];
        if (id !== undefined) comandar({ tipo: "fecharSem", participacaoId: id });
        return;
      }
      case "trocarJogadores":
        aoTrocarJogadores();
        return;
      case "desempatar":
        comandar({ tipo: "desempatar" });
        return;
      case "dividir":
        comandar({ tipo: "dividirEmpate" });
        return;
    }
  }

  function tecla(t: TeclaDaFileira, linha: "primeira" | "segunda") {
    const travada = !t.trava.pode;
    // O motivo mora no apoio embaixo da fileira (a casa não cresce); sem apoio, embaixo da tecla.
    const noApoio = travada && apoio !== null;
    const atalho = toque ? null : t.atalho;
    const ehJogar = t.acao === "jogar" || t.acao === "jogarOutraVez";
    const descricao = [
      noApoio ? idApoio : null,
      ehJogar && jogar.consequencia !== null ? idConsequencia : null,
    ]
      .filter(Boolean)
      .join(" ");
    const botao = (
      <Tecla
        ref={ehJogar ? teclaJogar : t.acao === "parar" ? teclaParar : undefined}
        cor={t.cor}
        altura={linha === "primeira" ? "g" : "m"}
        className="rodada-tecla"
        pressionada={
          (atalho === "espaco" && afundada === "jogar") ||
          (atalho === "esc" && afundada === "parar")
        }
        {...(atalho === null
          ? {}
          : { "aria-keyshortcuts": atalho === "espaco" ? "Space" : "Escape" })}
        {...(noApoio ? { "aria-disabled": true } : { motivo: t.trava.motivo ?? undefined })}
        {...(descricao === "" ? {} : { "aria-describedby": descricao })}
        onClick={() => agir(t)}
      >
        {t.texto}
      </Tecla>
    );
    if (atalho === null) return botao;
    return (
      <Tooltip>
        <TooltipTrigger asChild>{botao}</TooltipTrigger>
        <TooltipContent className="rodada-dica">
          {atalho === "espaco" ? DICA_ATALHO_ESPACO : DICA_ATALHO_ESC}
        </TooltipContent>
      </Tooltip>
    );
  }

  const casa = (t: TeclaDaFileira | null, n: 1 | 2) =>
    t === null ? (
      <div className="rodada-casa" data-casa={n} data-vazia="" aria-hidden="true" />
    ) : (
      <div className="rodada-casa" data-casa={n}>
        {tecla(t, "primeira")}
      </div>
    );

  let display: ReactNode;
  if (fase === "emAndamento") {
    display = (
      <DisplayLista rotulo={ESCALADOS} itens={vista.escalados.map(itemEscalado)} vazio="" />
    );
  } else if (resultado !== null) {
    display = (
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
    );
  } else {
    display = (
      <DisplayLista
        rotulo={ESCALADOS}
        itens={vista.escalados.map(itemEscalado)}
        vazio={ESCALE_QUEM}
      />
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
      <Bloco titulo={vista.titulo} idTitulo={ID_TITULO_RODADA}>
        <TooltipProvider delayDuration={300}>
          <div className="rodada-corpo">
            <div className="rodada-fileira">
              {casa(fileira.casa1, 1)}
              {casa(fileira.casa2, 2)}
              {fileira.segunda.map((t) => (
                <div
                  key={`${t.acao}:${t.ids?.join(",") ?? ""}`}
                  className="rodada-casa rodada-casa-segunda"
                >
                  {tecla(t, "segunda")}
                </div>
              ))}
            </div>
            {apoio !== null && (
              <p id={idApoio} className="rodada-apoio">
                <Icone nome="alerta" tamanho={20} />
                <span>{apoio}</span>
              </p>
            )}
            {jogar.consequencia !== null && fase !== "emAndamento" && (
              <p id={idConsequencia} className="rodada-consequencia">
                {jogar.consequencia}
              </p>
            )}
            {empate?.voltouAPendente != null && (
              <Aviso tipo="info" texto={empate.voltouAPendente} />
            )}
            {display}
          </div>
        </TooltipProvider>
      </Bloco>
    </div>
  );
}

import { XIcon } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";
import { AcaoEstado } from "../componentes/AcaoEstado.tsx";
import { Avatar } from "../componentes/avatar/Avatar.tsx";
import type { DadosAvatar } from "../componentes/avatar/estilos.ts";
import { Confirmacao } from "../componentes/Confirmacao.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import { Sheet, SheetClose, SheetContent, SheetTitle } from "../componentes/ui/sheet.tsx";
import type { Jogo } from "../conexao/useJogo.ts";
import { Sobre } from "./Sobre.tsx";
import { TeclaInstalar } from "./TeclaInstalar.tsx";
import {
  ACOES_SOM,
  ESTADOS_SOM,
  FECHAR_MENU,
  SAIR_DO_JOGO,
  SAIR_JOGO,
  SEM_CONEXAO_SERVIDOR,
  SOBRE,
  SOM,
  TROCAR_DEPOIS,
  TROCAR_NOME,
} from "./textos.ts";
import "../componentes/Rotulo.css";
import "./painel.css";

/**
 * O que o painel oferece em cada momento (spec R1 §7.4, "O painel por momento"): `livre` é a sala,
 * assistindo, o resultado e o fim; `escalado` é antes do JOGAR; `minhaRodada`, do JOGAR até o
 * resultado.
 */
export type MomentoPainel = "livre" | "escalado" | "minhaRodada";

const AVATAR_PAINEL = 52;

/**
 * O painel lateral do avatar (D-99a, D-102a): entra pela direita, cobre ~80% da largura e some
 * inteiro ao fechar (✕, Esc, véu). Mora num pedaço preguiçoso (`carregarPainel`), com o CSS dele.
 * Não edita nada e não fecha sozinho quando a rodada começa (spec R2 §5.7); a janela "Sair do
 * jogo?" fecha junto com ele. SOBRE fecha o painel e abre o Sobre sobre o jogo (spec R2 §5.8).
 */
export function PainelJogador({
  aberto,
  aoFechar,
  eu,
  momento,
  rodadaEmAndamento,
  semServidor,
  mudo,
  setMudo,
  jogo,
  aoTrocarNome,
  trocandoNome = false,
  refAvatar,
}: {
  aberto: boolean;
  aoFechar(): void;
  eu: { nome: string; avatar: DadosAvatar };
  momento: MomentoPainel;
  rodadaEmAndamento: boolean;
  semServidor: boolean;
  mudo: boolean;
  setMudo(mudo: boolean): void;
  jogo: Pick<Jogo, "enviar">;
  aoTrocarNome(): void;
  /** A tela de trocar já está aberta: tocar de novo só fecha o painel. */
  trocandoNome?: boolean;
  refAvatar: RefObject<HTMLButtonElement | null>;
}) {
  const [saindo, setSaindo] = useState(false);
  const [sobre, setSobre] = useState(false);
  /** Fechando para a tela de trocar ou para o Sobre: o foco é deles, e não volta ao avatar. */
  const semFoco = useRef(false);
  const titulo = useRef<HTMLHeadingElement>(null);

  const minhaRodada = momento === "minhaRodada";
  // como na `main`: com rodada em andamento, mesmo sem mim, a troca fica para depois
  const motivoTrocar = rodadaEmAndamento ? TROCAR_DEPOIS : undefined;
  const motivoSair = semServidor ? SEM_CONEXAO_SERVIDOR : undefined;

  // Fechado, a janela do SAIR não volta ao reabrir.
  useEffect(() => {
    if (aberto) {
      semFoco.current = false;
      return;
    }
    setSaindo(false);
  }, [aberto]);
  // Na minha rodada não há SAIR; sem conexão o `sair` se perderia.
  useEffect(() => {
    if (minhaRodada || motivoSair !== undefined) setSaindo(false);
  }, [minhaRodada, motivoSair]);

  return (
    <>
      <Sheet
        open={aberto}
        onOpenChange={(abrir) => {
          if (!abrir) aoFechar();
        }}
      >
        <SheetContent
          side="right"
          showCloseButton={false}
          aria-describedby={undefined}
          className="painel-jogador w-[80%] gap-4"
          onOpenAutoFocus={(evento) => {
            // o Radix focaria o primeiro focável (o ✕)
            evento.preventDefault();
            titulo.current?.focus();
          }}
          onCloseAutoFocus={(evento) => {
            evento.preventDefault();
            if (!semFoco.current) refAvatar.current?.focus();
          }}
        >
          <div className="painel-jogador-topo">
            <Avatar dados={eu.avatar} tamanho={AVATAR_PAINEL} />
            <SheetTitle ref={titulo} tabIndex={-1} className="painel-jogador-nome">
              {eu.nome}
            </SheetTitle>
            <SheetClose className="painel-jogador-fechar" aria-label={FECHAR_MENU}>
              <XIcon className="size-6" aria-hidden />
            </SheetClose>
          </div>
          <div className="painel-jogador-som">
            <span className="rotulo-impresso">{SOM}</span>
            <AcaoEstado
              ligado={!mudo}
              acoes={ACOES_SOM}
              estados={ESTADOS_SOM}
              onMudar={(ligado) => setMudo(!ligado)}
            />
          </div>
          <div className="painel-jogador-teclas">
            {/* o motivo fica embaixo de cada tecla */}
            <div>
              <Tecla
                cor="cinzaClara"
                motivo={motivoTrocar}
                onClick={() => {
                  semFoco.current = !trocandoNome;
                  aoTrocarNome();
                }}
              >
                {TROCAR_NOME}
              </Tecla>
            </div>
            {/* nunca na escalação nem na rodada (D-86) */}
            {momento === "livre" && <TeclaInstalar />}
            <div>
              <Tecla
                cor="superficie"
                onClick={() => {
                  semFoco.current = true;
                  setSobre(true);
                  aoFechar();
                }}
              >
                {SOBRE}
              </Tecla>
            </div>
            {/* na minha rodada não há como sair, como na `main` */}
            {!minhaRodada && (
              <div className="painel-jogador-sair">
                <Tecla cor="cinzaClara" motivo={motivoSair} onClick={() => setSaindo(true)}>
                  {SAIR_DO_JOGO}
                </Tecla>
              </div>
            )}
          </div>
        </SheetContent>
        <Confirmacao
          aberta={aberto && saindo && motivoSair === undefined}
          onFechar={() => setSaindo(false)}
          titulo={SAIR_JOGO.titulo}
          consequencia={SAIR_JOGO.consequencia}
          textoConfirmar={SAIR_JOGO.confirmar}
          onConfirmar={() => jogo.enviar({ tipo: "sair" })}
        />
      </Sheet>
      <Sobre aberto={sobre} onFechar={() => setSobre(false)} voltarA={refAvatar} />
    </>
  );
}

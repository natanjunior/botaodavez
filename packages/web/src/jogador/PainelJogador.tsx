import { XIcon } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";
import { AcaoEstado } from "../componentes/AcaoEstado.tsx";
import { Avatar } from "../componentes/avatar/Avatar.tsx";
import type { DadosAvatar } from "../componentes/avatar/estilos.ts";
import { Confirmacao } from "../componentes/Confirmacao.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import { Sheet, SheetClose, SheetContent, SheetTitle } from "../componentes/ui/sheet.tsx";
import type { Jogo } from "../conexao/useJogo.ts";
import { TeclaInstalar } from "./TeclaInstalar.tsx";
import { mesmoAvatar, type PedidoRenomear, TrocarNome } from "./TrocarNome.tsx";
import {
  ACOES_SOM,
  DICA_SILENCIOSO_IPHONE,
  ESTADOS_SOM,
  FECHAR_MENU,
  jogoCodigo,
  SAIR_DO_JOGO,
  SAIR_JOGO,
  SEM_CONEXAO_SERVIDOR,
  SOM,
  TROCAR_DEPOIS,
  TROCAR_NOME,
} from "./textos.ts";
import "./painel.css";

/**
 * O que o painel oferece em cada momento (spec R1 §7.4, "O painel por momento"): `livre` é a sala,
 * assistindo, o resultado e o fim; `escalado` é antes do JOGAR; `minhaRodada`, do JOGAR até o
 * resultado.
 */
export type MomentoPainel = "livre" | "escalado" | "minhaRodada";

const AVATAR_PAINEL = 56;

/**
 * O painel lateral do avatar (D-99a, D-102a): entra pela direita, cobre ~80% da largura e some
 * inteiro ao fechar (✕, Esc, véu). Mora num pedaço preguiçoso (`carregarPainel`), com o CSS dele.
 * Quem decide abrir e fechar é a `TelaJogo` (ela fecha sozinha quando a minha rodada começa); a
 * janela "Sair do jogo?" aberta aqui dentro fecha junto.
 */
export function PainelJogador({
  aberto,
  aoFechar,
  eu,
  codigo,
  momento,
  semServidor,
  mudo,
  setMudo,
  jogo,
  aoPedirRenomear,
  refAvatar,
}: {
  aberto: boolean;
  aoFechar(): void;
  eu: { nome: string; avatar: DadosAvatar };
  codigo: string;
  momento: MomentoPainel;
  semServidor: boolean;
  mudo: boolean;
  setMudo(mudo: boolean): void;
  jogo: Pick<Jogo, "enviar" | "ultimaRecusa" | "ultimoErro">;
  aoPedirRenomear(pedido: PedidoRenomear): void;
  refAvatar: RefObject<HTMLButtonElement | null>;
}) {
  const [formulario, setFormulario] = useState(false);
  const [saindo, setSaindo] = useState(false);
  /** O `renomear` mandado daqui, esperando o retrato com o nome e o avatar novos. */
  const [pedido, setPedido] = useState<PedidoRenomear | null>(null);
  /** O pedido é do formulário aberto: depois de VOLTAR, o retrato dele não fecha o reaberto. */
  const formularioEsperando = useRef(false);
  const [focarTrocar, setFocarTrocar] = useState(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  const teclaTrocar = useRef<HTMLButtonElement>(null);

  const minhaRodada = momento === "minhaRodada";
  const motivoTrocar = minhaRodada ? TROCAR_DEPOIS : undefined;
  const motivoSair = semServidor ? SEM_CONEXAO_SERVIDOR : undefined;
  // `navigator.platform` está obsoleto; o iPad novo se diz Mac e fica sem a dica
  const iphone = /iPhone|iPad/.test(navigator.userAgent);

  // Fechado (pela pessoa ou sozinho, quando a rodada começa): a janela e o formulário não voltam
  // ao reabrir.
  useEffect(() => {
    if (aberto) return;
    setSaindo(false);
    setFormulario(false);
  }, [aberto]);
  // Na minha rodada o formulário não cabe; sem conexão o `sair` se perderia.
  useEffect(() => {
    if (minhaRodada) setFormulario(false);
  }, [minhaRodada]);
  useEffect(() => {
    if (minhaRodada || motivoSair !== undefined) setSaindo(false);
  }, [minhaRodada, motivoSair]);

  // O retrato trouxe o nome e o avatar pedidos: volta ao menu, com o foco no TROCAR NOME.
  useEffect(() => {
    if (pedido === null) return;
    if (eu.nome !== pedido.nome || !mesmoAvatar(eu.avatar, pedido.avatar)) return;
    setPedido(null);
    if (formulario && formularioEsperando.current) {
      setFormulario(false);
      setFocarTrocar(true);
    }
  }, [eu, pedido, formulario]);

  useEffect(() => {
    if (!focarTrocar) return;
    setFocarTrocar(false);
    teclaTrocar.current?.focus();
  }, [focarTrocar]);

  return (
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
          refAvatar.current?.focus();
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
        <p className="painel-jogador-codigo">{jogoCodigo(codigo)}</p>
        {formulario ? (
          <TrocarNome
            dentroDoPainel
            atual={eu}
            jogo={jogo}
            aoPedir={(p) => {
              formularioEsperando.current = true;
              setPedido(p);
              aoPedirRenomear(p);
            }}
            aoFechar={() => {
              setFormulario(false);
              setFocarTrocar(true);
            }}
          />
        ) : (
          <>
            <div className="painel-jogador-som">
              <span>{SOM}</span>
              <AcaoEstado
                ligado={!mudo}
                acoes={ACOES_SOM}
                estados={ESTADOS_SOM}
                onMudar={(ligado) => setMudo(!ligado)}
              />
            </div>
            {iphone && <p className="painel-jogador-dica">{DICA_SILENCIOSO_IPHONE}</p>}
            <div className="painel-jogador-teclas">
              {/* o motivo fica embaixo de cada tecla */}
              <div>
                <Tecla
                  ref={teclaTrocar}
                  cor="cinzaClara"
                  motivo={motivoTrocar}
                  onClick={() => {
                    formularioEsperando.current = false;
                    setFormulario(true);
                  }}
                >
                  {TROCAR_NOME}
                </Tecla>
              </div>
              {/* nunca na escalação nem na rodada (D-86) */}
              {momento === "livre" && <TeclaInstalar />}
              {/* na minha rodada não há como sair, como na `main` */}
              {!minhaRodada && (
                <div className="painel-jogador-sair">
                  <Tecla cor="cinzaClara" motivo={motivoSair} onClick={() => setSaindo(true)}>
                    {SAIR_DO_JOGO}
                  </Tecla>
                </div>
              )}
            </div>
          </>
        )}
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
  );
}

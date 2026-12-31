import { type ReactNode, useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AvisoVersao } from "../aparelho/AvisoVersao.tsx";
import { livreNaMesa, semRodada } from "../aparelho/momento.ts";
import { Aviso } from "../componentes/Aviso.tsx";
import { DisplayLista } from "../componentes/DisplayLista.tsx";
import { focar } from "../componentes/foco.ts";
import { Tecla } from "../componentes/Tecla.tsx";
import { useIsMobile } from "../componentes/ui/use-mobile.ts";
import { TelaAtualizeOApp, TelaSemConexao } from "../conexao/TelaDaConexao.tsx";
import { chaveDaMesa, dispensarResultado, memoriaDe } from "../jogador/memoriaDaPagina.ts";
import {
  ERRO_PROGRAMA,
  RECARREGAR,
  RECONECTANDO,
  SEM_CONEXAO_COMPUTADOR,
} from "../jogador/textos.ts";
import { type ApiJogos, criarApiJogos } from "./api.ts";
import { BlocoJogadores } from "./BlocoJogadores.tsx";
import { BlocoJogo } from "./BlocoJogo.tsx";
import { BlocoPedidos } from "./BlocoPedidos.tsx";
import { BlocoPlacar } from "./BlocoPlacar.tsx";
import { BlocoRodada } from "./BlocoRodada.tsx";
import { ID_TITULO_JOGADORES } from "./ids.ts";
import { useAnunciarJogoAberto } from "./jogoAberto.tsx";
import { ModuloFimMesa } from "./ModuloFimMesa.tsx";
import { mesaDoOrganizador } from "./mesaDoOrganizador.ts";
import { useMainDaPagina, useTituloDaPagina } from "./PaginaOrganizador.tsx";
import type { Sessao } from "./sessao.ts";
import {
  GRAVACAO_ATRASADA,
  GRAVACAO_FALHOU,
  JOGO_APAGADO,
  JOGO_NAO_EXISTE,
  MESA,
  SAIR,
} from "./textos.ts";
import { useAtalhos } from "./useAtalhos.ts";
import { useConexaoDaMesa } from "./useConexaoDaMesa.ts";
import { useEscalacao } from "./useEscalacao.ts";

/** Fora do retrato `jogo`: a mesma referência, para o rascunho não ver uma escalação nova a cada render. */
const SEM_ESCALACAO: readonly string[] = [];

type PropsMesa = {
  codigo: string;
  sessao: Pick<Sessao, "jwt" | "renovar" | "sair" | "estado">;
  /** Os testes sempre passam uma falsa, para nunca fazer `fetch` de verdade. */
  api?: ApiJogos;
  WebSocket?: typeof WebSocket;
  urlServidor?: string;
};

/**
 * A mesa de controle (T9, spec §6.4): a conexão, os avisos do topo e o rack. Só monta com
 * sessão (o portão da `PaginaOrganizador`). No rack: RODADA, PEDIDOS PARA ENTRAR, JOGADORES, o
 * JOGO e o PLACAR; e o fim de jogo. O rascunho da escalação (`useEscalacao`)
 * e o `listaRef` dos JOGADORES moram aqui: a RODADA usa os mesmos (JOGAR SEM, TROCAR JOGADORES).
 */
export function TelaMesa({ codigo, sessao, api, WebSocket, urlServidor }: PropsMesa) {
  const apiJogos = useMemo(() => api ?? criarApiJogos({ sessao }), [api, sessao]);
  const conexao = useConexaoDaMesa({
    codigo,
    sessao,
    ...(WebSocket === undefined ? {} : { WebSocket }),
    ...(urlServidor === undefined ? {} : { urlServidor }),
  });
  const { jogo, situacao, comandar, recusaGenerica, nomeInvalido, conectada, semConexao } = conexao;
  const retrato = jogo.retrato;
  // O fim também traz o nome do jogo: o cabeçalho continua com ele (spec §6.4).
  const nomeJogo = retrato?.tipo === "jogo" || retrato?.tipo === "fim" ? retrato.nomeJogo : null;
  useTituloDaPagina(nomeJogo);
  useAnunciarJogoAberto(
    nomeJogo === null ? null : { codigo, nome: nomeJogo, encerrado: retrato?.tipo === "fim" },
  );
  const escalar = useEscalacao({
    escalacao: retrato?.tipo === "jogo" ? retrato.escalacao : SEM_ESCALACAO,
    ultimaRecusa: jogo.ultimaRecusa,
    comandar,
    conectada,
  });
  const listaJogadores = useRef<HTMLDivElement>(null);
  /** Quem o ACEITAR acabou de aceitar: o foco vai à linha dele nos JOGADORES. */
  const aceito = useRef<string | null>(null);
  const aoAceitar = useCallback((participacaoId: string) => {
    aceito.current = participacaoId;
  }, []);
  // As teclas grandes da RODADA (o foco devolvido dela vai ao título, não a elas: E5 T11).
  const teclaJogar = useRef<HTMLButtonElement>(null);
  const teclaParar = useRef<HTMLButtonElement>(null);
  // A `vista` sai da memória da página a cada render; dispensar o resultado muda só a memória.
  const [, setVersao] = useState(0);
  const rodadaId = retrato?.tipo === "jogo" ? (retrato.rodada?.id ?? null) : null;
  /**
   * TROCAR JOGADORES (N10, revisa a D-74): tira o resultado da tela sem mandar `escalar` (a
   * escalação continua e fica editável) e leva o foco ao título de JOGADORES, sem rolar.
   */
  const trocarJogadores = useCallback(() => {
    if (rodadaId !== null) dispensarResultado(memoriaDe(chaveDaMesa(codigo)), rodadaId);
    setVersao((v) => v + 1);
    focar(document.getElementById(ID_TITULO_JOGADORES));
  }, [codigo, rodadaId]);
  const redesenhar = useCallback(() => setVersao((v) => v + 1), []);
  const isMobile = useIsMobile();
  const faixa = useRef<HTMLDivElement>(null);
  // Na faixa de uma linha (abaixo de 64rem), o texto inteiro dos avisos fica no `title`.
  useLayoutEffect(() => {
    const el = faixa.current;
    if (el !== null) el.title = el.textContent ?? "";
  });

  // A mesa só desenha o rack com a conexão aberta ou reconectando; nas outras situações, nenhum
  // atalho. O "visto por último" não precisa de relógio próprio: cada retrato redesenha. A trava
  // da rodada passa sem retrato novo, e quem agenda o redesenho é o `BlocoRodada`.
  const noRack = situacao === "aberta" || situacao === "reconectando";
  const vista =
    noRack && retrato?.tipo === "jogo"
      ? mesaDoOrganizador({
          retrato,
          memoria: memoriaDe(chaveDaMesa(codigo)),
          agora: Date.now(),
          conectada,
        })
      : null;
  const main = useMainDaPagina();
  const { afundada } = useAtalhos({
    espaco: vista?.jogar.atalho ? () => comandar({ tipo: "jogar" }) : null,
    esc: vista?.parar.aparece && vista.parar.pode ? () => comandar({ tipo: "parar" }) : null,
    main,
  });

  switch (situacao) {
    case "conectando":
      // Os fechamentos que decidem a tela já saíram acima (no `situacaoDa`): aqui, o app
      // desatualizado ou a T11 (spec E6 §6.5 e §6.6), e senão o carregando.
      if (jogo.precisaAtualizar) return <TelaAtualizeOApp codigo={codigo} />;
      if (semConexao.motivo !== null) {
        return (
          <TelaSemConexao
            texto={SEM_CONEXAO_COMPUTADOR}
            motivo={semConexao.motivo}
            codigo={codigo}
            tentarAgora={semConexao.tentarAgora}
            tentando={semConexao.tentando}
            limiteAte={semConexao.limiteAte}
            // só a sessão deste aparelho (D-78); com ela fora, o portão mostra o login
            extra={
              <Tecla cor="cinzaClara" onClick={() => void sessao.sair().catch(() => {})}>
                {SAIR}
              </Tecla>
            }
          />
        );
      }
      return <DisplayLista rotulo={MESA} itens={[]} vazio="" carregando />;
    case "naoExiste":
      // Sem VOLTAR AOS JOGOS: a sidebar ao lado (ou o gatilho dela) faz o papel.
      return <Aviso tipo="alerta" texto={JOGO_NAO_EXISTE} />;
    case "apagado":
      // O servidor também fecha com 4410 quando o cérebro do jogo é desligado sem o jogo ter
      // sido apagado; até a E7, a mesa diz "apagado" nesse caso raro (spec §6.4).
      return <Aviso tipo="alerta" texto={JOGO_APAGADO} />;
    case "erroPrograma":
      // 4400 (D-97a, O-12): o mesmo "Algo deu errado" do celular, com RECARREGAR.
      return (
        <Aviso
          tipo="alerta"
          texto={ERRO_PROGRAMA}
          acao={<Tecla onClick={() => window.location.reload()}>{RECARREGAR}</Tecla>}
        />
      );
  }

  const avisos: ReactNode[] = [];
  if (situacao === "reconectando")
    avisos.push(<Aviso key="reconectando" tipo="reconectando" texto={RECONECTANDO} />);
  // a mesa só fica ocupada com a rodada em andamento (D-85); a escalação pronta não conta
  avisos.push(
    <AvisoVersao
      key="versao"
      livre={livreNaMesa(retrato)}
      semRodada={semRodada(retrato)}
      precisaAtualizar={jogo.precisaAtualizar}
    />,
  );
  if (jogo.gravacao === "atrasada")
    avisos.push(<Aviso key="gravacao" tipo="info" texto={GRAVACAO_ATRASADA} />);
  if (jogo.gravacao === "falhou")
    avisos.push(<Aviso key="gravacao" tipo="alerta" texto={GRAVACAO_FALHOU} />);
  if (recusaGenerica !== null)
    avisos.push(<Aviso key="recusa" tipo="alerta" texto={recusaGenerica} />);

  let conteudo: ReactNode = null;
  if (retrato?.tipo === "fim") {
    conteudo = <ModuloFimMesa retrato={retrato} />;
  } else if (retrato?.tipo === "jogo" && vista !== null) {
    const pilha = isMobile ? null : <div className="mesa-avisos">{avisos}</div>;
    conteudo = (
      <div className="mesa">
        <div className="mesa-coluna-jogo">
          {pilha}
          <BlocoJogo
            retrato={retrato}
            api={apiJogos}
            comandar={comandar}
            nomeInvalido={nomeInvalido}
            semConexao={vista.semConexao}
            rodadaEmAndamento={vista.fase === "emAndamento"}
          />
        </div>
        <div className="mesa-coluna-principal">
          <BlocoRodada
            vista={vista}
            comandar={comandar}
            escalar={escalar}
            aoTrocarJogadores={trocarJogadores}
            aoPassarDaTrava={redesenhar}
            teclaJogar={teclaJogar}
            teclaParar={teclaParar}
            afundada={afundada}
          />
          <BlocoPedidos
            pedidos={vista.pedidos}
            comandar={comandar}
            semConexao={vista.semConexao}
            aoAceitar={aoAceitar}
          />
          <BlocoJogadores
            linhas={vista.linhas}
            escalar={escalar}
            comandar={comandar}
            semConexao={vista.semConexao}
            listaRef={listaJogadores}
            aceito={aceito}
            fase={vista.fase}
          />
          <BlocoPlacar placar={vista.placar} />
        </div>
      </div>
    );
    // Com a mesa na tela, os avisos moram no topo da coluna JOGO (ou na faixa reservada).
    return (
      <>
        {isMobile && (
          <div ref={faixa} className="mesa-faixa">
            {avisos}
          </div>
        )}
        {conteudo}
      </>
    );
  }

  return (
    <>
      {avisos}
      {conteudo}
    </>
  );
}

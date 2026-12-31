import { normalizarCodigo, type Retrato } from "@bdv/domain";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { AvisoVersao } from "../aparelho/AvisoVersao.tsx";
import { livreNoCelular, semRodada } from "../aparelho/momento.ts";
import { apagarPerfil, guardarPerfil } from "../aparelho/perfil.ts";
import { useSons } from "../aparelho/sons.ts";
import { useVisibilidade } from "../aparelho/useVisibilidade.ts";
import { useWakeLock } from "../aparelho/useWakeLock.ts";
import { Aviso } from "../componentes/Aviso.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import type { MetaMensagem } from "../conexao/conexao.ts";
import { olaDoJogador } from "../conexao/ola.ts";
import { TelaAtualizeOApp, TelaSemConexao } from "../conexao/TelaDaConexao.tsx";
import { lerToken, trocarToken } from "../conexao/token.ts";
import { useJogo } from "../conexao/useJogo.ts";
import { useSemConexao } from "../conexao/useSemConexao.ts";
import { BarraTopo } from "./BarraTopo.tsx";
import { CardJogo } from "./CardJogo.tsx";
import { CardRodada } from "./CardRodada.tsx";
import { carregarPainel, preCarregarPainel } from "./carregarPainel.ts";
import type { TelaDoCard } from "./displayDoMomento.ts";
import { FormularioCodigo } from "./FormularioCodigo.tsx";
import { ListaJogadores } from "./ListaJogadores.tsx";
import { ModuloAguardando } from "./ModuloAguardando.tsx";
import { ModuloFim } from "./ModuloFim.tsx";
import { memoriaDe, registrarRetrato } from "./memoriaDaPagina.ts";
import type { MomentoPainel, PainelJogador } from "./PainelJogador.tsx";
import { TelaEntrar } from "./TelaEntrar.tsx";
import { mesmoAvatar, type PedidoRenomear, TrocarNome } from "./TrocarNome.tsx";
import { type RetratoJogo, type Tela, telaDoJogador } from "./telaDoJogador.ts";
import {
  ATUALIZE_O_APP_TEXTO,
  CARREGANDO,
  CODIGO_INEXISTENTE,
  ERRO_PROGRAMA,
  NOME_PRODUTO,
  RECARREGAR,
  RECONECTANDO,
  SEM_CONEXAO_CELULAR,
} from "./textos.ts";
import { useFocoDevolvido } from "./useFocoDevolvido.ts";
import "./jogador.css";

type Opcoes = {
  /** Só os testes passam: o `WebSocketFalso` e o servidor de mentira. */
  WebSocket?: typeof WebSocket | undefined;
  urlServidor?: string | undefined;
};

/**
 * A rota `/<codigo>` (spec §6.1). Só valida o código: o `useJogo` mora no `JogoConectado`, que
 * não monta com um código inválido (nenhuma conexão) e remonta a cada código.
 */
export function TelaJogo({ codigo, WebSocket, urlServidor }: { codigo: string } & Opcoes) {
  const navegar = useNavigate();
  const normalizado = normalizarCodigo(codigo);

  useEffect(() => {
    if (normalizado !== null && normalizado !== codigo)
      void navegar({ to: "/$codigo", params: { codigo: normalizado }, replace: true });
  }, [codigo, normalizado, navegar]);

  if (normalizado === null) {
    return (
      <Pagina>
        <AvisoVersao livre semRodada precisaAtualizar={false} />
        <FormularioCodigo
          key={codigo}
          inicial={codigo}
          erro={CODIGO_INEXISTENTE}
          aoEntrar={(outro) => void navegar({ to: "/$codigo", params: { codigo: outro } })}
        />
      </Pagina>
    );
  }
  return (
    <JogoConectado
      key={normalizado}
      codigo={normalizado}
      WebSocket={WebSocket}
      urlServidor={urlServidor}
    />
  );
}

/** As telas sem a barra do topo (formulário, erro, carregando, sem conexão). */
function Pagina({ children }: { children: ReactNode }) {
  return (
    <main className="jogador">
      <h1 className="sr-only">{NOME_PRODUTO}</h1>
      {children}
    </main>
  );
}

/**
 * A página do jogo, do aguardando ao FIM (spec R1 §7.4): a `BarraTopo` traz o `h1`, as peças ficam
 * a 12 px (DJ-05) e o "puxar para recarregar" não age (J-12).
 */
function PaginaDoJogo({ fim = false, children }: { fim?: boolean; children: ReactNode }) {
  return <main className={fim ? "jogador jogo fim" : "jogador jogo"}>{children}</main>;
}

const TIPOS_DO_CARD: ReadonlySet<Tela["tipo"]> = new Set([
  "sala",
  "escalado",
  "rodada",
  "espectador",
  "resultado",
  "parada",
]);

function ehTelaDoCard(t: Tela): t is TelaDoCard {
  return TIPOS_DO_CARD.has(t.tipo);
}

/**
 * O que o painel oferece (spec R1 §7.4, "O painel por momento"): na minha rodada, o SAIR some; na
 * escalação, o INSTALAR some (D-86), também no resultado com a escalação mantida.
 */
function momentoDoPainel(t: Tela, r: RetratoJogo): MomentoPainel {
  if (t.tipo === "rodada") return "minhaRodada";
  return r.eu !== null && r.escalacao.includes(r.eu) ? "escalado" : "livre";
}

function JogoConectado({ codigo, WebSocket, urlServidor }: { codigo: string } & Opcoes) {
  const navegar = useNavigate();
  const { tocar, mudo, setMudo } = useSons();
  // Sobe a cada confete pedido por um efeito (virada para `dividido`); o `CardRodada` o lê.
  const [confeteExtra, setConfeteExtra] = useState(0);
  /** A recusa `jogoEncerrado` na entrada: mostra o formulário, como o `naoExiste` (§6.2). */
  const [encerrado, setEncerrado] = useState(false);
  /** Chave da `TelaEntrar`: nova a cada "outra pessoa", para os campos começarem limpos. */
  const [chaveEntrar, setChaveEntrar] = useState(0);
  /** O título do card da rodada: o foco devolvido vai para ele (nunca para a lista JOGADORES). */
  const tituloCard = useRef<HTMLHeadingElement>(null);
  const refAvatar = useRef<HTMLButtonElement>(null);
  const [trocarNomeAberto, setTrocarNomeAberto] = useState(false);
  /** O pedido é da tela aberta: depois de VOLTAR, o retrato dele não fecha a reaberta. */
  const telaEsperando = useRef(false);
  /** Depois de a tela de trocar fechar, o foco vai para a tecla do avatar. */
  const [focarAvatar, setFocarAvatar] = useState(false);
  /** O `renomear` mandado pela tela de trocar, esperando o retrato com o nome e o avatar novos. */
  const [pedidoRenomear, setPedidoRenomear] = useState<PedidoRenomear | null>(null);
  /**
   * O pedaço do painel, depois do primeiro toque no avatar. Sem `React.lazy`: o `lazy` guardaria
   * a promessa rejeitada para sempre, e a rejeição desmontaria a tela inteira.
   */
  const [Painel, setPainel] = useState<typeof PainelJogador | null>(null);
  const [painelAberto, setPainelAberto] = useState(false);
  /** O pedaço não veio nem na segunda tentativa: o aviso com RECARREGAR, abaixo do card. */
  const [falhaPainel, setFalhaPainel] = useState(false);

  const jogo = useJogo({
    codigo,
    ola: olaDoJogador({ token: lerToken }),
    // no ouvinte, antes do render: a memória já está em dia quando a tela é escolhida
    aoRetrato(r: Retrato, meta: MetaMensagem) {
      for (const efeito of registrarRetrato(memoriaDe(codigo), r, meta)) {
        if (efeito.tipo === "som") tocar(efeito.som);
        else setConfeteExtra((n) => n + 1);
      }
    },
    ...(WebSocket === undefined ? {} : { WebSocket }),
    ...(urlServidor === undefined ? {} : { urlServidor }),
  });

  useVisibilidade({
    aoOcultar: jogo.suspender,
    aoMostrar: jogo.retomar,
  });
  const semConexao = useSemConexao(jogo);

  // no ocioso: o primeiro toque no avatar abre sem esperar a rede
  useEffect(() => {
    preCarregarPainel();
  }, []);

  const tela = telaDoJogador({
    retrato: jogo.retrato,
    fechamento: jogo.fechamento,
    memoria: memoriaDe(codigo),
    trocarNomeAberto,
  });
  const retrato = jogo.retrato;
  const retratoJogo = retrato?.tipo === "jogo" ? retrato : null;
  const euId = retratoJogo?.eu ?? null;
  const eu = retratoJogo?.jogadores.find((j) => j.participacaoId === euId) ?? null;

  // O hook procura primeiro a "lista" e depois um `.bloco-titulo` dentro do "título": os dois são
  // o título do card, para o foco nunca cair na lista JOGADORES (spec R1 §7.3).
  useFocoDevolvido({ lista: tituloCard, titulo: tituloCard, chave: retrato });

  // Fora da tela do jogo, o painel fecha: voltar não reabre o esquecido.
  const naTelaDoJogo =
    !encerrado && retratoJogo !== null && (ehTelaDoCard(tela) || tela.tipo === "trocarNome");
  useEffect(() => {
    if (!naTelaDoJogo) setPainelAberto(false);
  }, [naTelaDoJogo]);

  // Uma rodada em andamento toma o lugar da tela de trocar, que não volta depois dela; sair da tela
  // do jogo (tirado, fim) também a fecha.
  const rodadaAssumiu =
    tela.tipo === "rodada" || tela.tipo === "espectador" || (retrato !== null && !retratoJogo);
  useEffect(() => {
    if (rodadaAssumiu) setTrocarNomeAberto(false);
  }, [rodadaAssumiu]);

  // O retrato trouxe o meu nome e avatar pedidos: fecha a tela e guarda o que veio nele.
  useEffect(() => {
    if (pedidoRenomear === null || eu === null) return;
    if (eu.nome !== pedidoRenomear.nome || !mesmoAvatar(eu.avatar, pedidoRenomear.avatar)) return;
    guardarPerfil({ nome: eu.nome, avatar: eu.avatar });
    setPedidoRenomear(null);
    if (trocarNomeAberto && telaEsperando.current) {
      setTrocarNomeAberto(false);
      setFocarAvatar(true);
    }
  }, [eu, pedidoRenomear, trocarNomeAberto]);

  useEffect(() => {
    if (!focarAvatar) return;
    setFocarAvatar(false);
    refAvatar.current?.focus();
  }, [focarAvatar]);

  function abrirTrocarNome() {
    setPainelAberto(false);
    // já aberta: um SALVAR esperando o retrato continua valendo
    if (trocarNomeAberto) return;
    telaEsperando.current = false;
    setTrocarNomeAberto(true);
  }

  // Não apaga o `pedidoRenomear`: o comando já saiu, e o perfil grava quando o retrato confirmar.
  function fecharTrocarNome() {
    setTrocarNomeAberto(false);
    setFocarAvatar(true);
  }

  // D-64: só o escalado (ou quem está na rodada) mantém a tela acesa. No formulário de erro
  // (4404/4410, `jogoEncerrado`), o retrato `jogo` guardado pelo `useJogo` é velho: solta.
  useWakeLock(
    tela.tipo !== "naoExiste" &&
      !encerrado &&
      ((euId !== null && retratoJogo?.escalacao.includes(euId) === true) || tela.tipo === "rodada"),
  );

  /**
   * Dois toques com o `import()` em curso dividem a mesma promessa (`carregarPainel`) e abrem um
   * painel só. A falha tenta de novo uma vez; falhando outra vez, o aviso aparece e nada abre.
   */
  async function abrirPainel() {
    let modulo: Awaited<ReturnType<typeof carregarPainel>>;
    try {
      modulo = await carregarPainel();
    } catch {
      try {
        modulo = await carregarPainel();
      } catch {
        setFalhaPainel(true);
        return;
      }
    }
    setFalhaPainel(false);
    setPainel(() => modulo.PainelJogador);
    setPainelAberto(true);
  }

  // Só fora da página do jogo, que tem a luz do card do jogo no lugar dele.
  const aviso =
    jogo.estado === "reconectando" ? <Aviso tipo="reconectando" texto={RECONECTANDO} /> : null;
  // Em todo `return` daqui (D-85: o FIM e fora do jogo também), sempre abaixo do que se toca. No
  // formulário de erro, o retrato `jogo` guardado é velho: ali ninguém está em rodada.
  const noFormulario = encerrado || tela.tipo === "naoExiste";
  const versao = (
    <AvisoVersao
      livre={noFormulario || livreNoCelular(retrato)}
      semRodada={noFormulario || semRodada(retrato)}
      precisaAtualizar={jogo.precisaAtualizar}
    />
  );

  function aoEntrarCodigo(digitado: string) {
    if (digitado === codigo) {
      setEncerrado(false);
      jogo.reabrir();
    } else {
      void navegar({ to: "/$codigo", params: { codigo: digitado } });
    }
  }

  function aoTrocarPessoa() {
    trocarToken();
    apagarPerfil();
    setChaveEntrar((n) => n + 1);
    jogo.reabrir();
  }

  if (encerrado || tela.tipo === "naoExiste") {
    return (
      <Pagina>
        {versao}
        <FormularioCodigo inicial={codigo} erro={CODIGO_INEXISTENTE} aoEntrar={aoEntrarCodigo} />
      </Pagina>
    );
  }

  if (tela.tipo === "erroPrograma") {
    return (
      <Pagina>
        <Aviso
          tipo="alerta"
          texto={ERRO_PROGRAMA}
          acao={<Tecla onClick={() => window.location.reload()}>{RECARREGAR}</Tecla>}
        />
        {versao}
      </Pagina>
    );
  }

  // Depois dos ramos que o fechamento decide (o formulário e o erro de programa), antes do resto:
  // sem retrato, o app desatualizado ou a T11 (spec E6 §6.5 e §6.6). Com retrato, nada muda.
  if (retrato === null && jogo.precisaAtualizar) {
    return (
      <Pagina>
        <TelaAtualizeOApp codigo={codigo} />
      </Pagina>
    );
  }
  if (semConexao.motivo !== null) {
    return (
      <Pagina>
        {versao}
        <TelaSemConexao
          texto={SEM_CONEXAO_CELULAR}
          motivo={semConexao.motivo}
          codigo={codigo}
          tentarAgora={semConexao.tentarAgora}
          tentando={semConexao.tentando}
          limiteAte={semConexao.limiteAte}
        />
      </Pagina>
    );
  }

  const conectado = jogo.estado === "aberta";
  switch (tela.tipo) {
    case "carregando":
      return (
        <Pagina>
          {aviso}
          {versao}
          <p className="jogador-carregando" role="status">
            {CARREGANDO}
          </p>
        </Pagina>
      );
    case "entrar":
      return (
        <TelaEntrar
          key={chaveEntrar}
          cabecalho={cabecalhoDe(retrato, codigo)}
          motivo={tela.motivo}
          jogo={jogo}
          aoTrocarPessoa={aoTrocarPessoa}
          aoJogoEncerrado={() => setEncerrado(true)}
          avisos={
            <>
              {aviso}
              {versao}
            </>
          }
        />
      );
    case "aguardando":
      return (
        <PaginaDoJogo>
          <BarraTopo eu={null} />
          <CardJogo nomeJogo={cabecalhoDe(retrato, codigo).nomeJogo} conectado={conectado} />
          <ModuloAguardando nome={tela.nome} avatar={tela.avatar} />
          {versao}
        </PaginaDoJogo>
      );
    case "fim":
      if (retrato?.tipo !== "fim") return null;
      return (
        <PaginaDoJogo fim>
          {/* sem avatar: não há mais participação */}
          <BarraTopo eu={null} />
          <ModuloFim retrato={retrato} aoVoltar={() => void navegar({ to: "/" })} />
          {versao}
        </PaginaDoJogo>
      );
  }

  if (retratoJogo === null || (!ehTelaDoCard(tela) && tela.tipo !== "trocarNome")) return null;
  const avisoDoPainel = (
    <Aviso
      tipo="info"
      texto={ATUALIZE_O_APP_TEXTO}
      acao={
        <Tecla cor="cinzaEscura" onClick={() => window.location.reload()}>
          {RECARREGAR}
        </Tecla>
      }
    />
  );
  // Nada acima do botão muda de altura entre os momentos (spec R1 §4): os avisos moram embaixo
  // do card da rodada, e a conexão, na luz do card do jogo.
  return (
    <PaginaDoJogo>
      <BarraTopo
        eu={eu}
        aoAbrirMenu={() => void abrirPainel()}
        refAvatar={refAvatar}
        aberto={painelAberto}
      />
      {ehTelaDoCard(tela) ? (
        <>
          <CardJogo nomeJogo={retratoJogo.nomeJogo} conectado={conectado} />
          <CardRodada
            codigo={codigo}
            tela={tela}
            retrato={retratoJogo}
            jogo={jogo}
            tocar={tocar}
            confeteExtra={confeteExtra}
            refTitulo={tituloCard}
          />
          {versao}
          {falhaPainel && avisoDoPainel}
          <ListaJogadores retrato={retratoJogo} />
        </>
      ) : (
        <>
          {eu !== null && (
            <TrocarNome
              atual={{ nome: eu.nome, avatar: eu.avatar }}
              jogo={jogo}
              aoPedir={(pedido) => {
                telaEsperando.current = true;
                setPedidoRenomear(pedido);
              }}
              aoFechar={fecharTrocarNome}
            />
          )}
          {/* a barra daqui não tem a luz do card do jogo */}
          {aviso}
          {versao}
          {falhaPainel && avisoDoPainel}
        </>
      )}
      {Painel !== null && eu !== null && (
        <Painel
          aberto={painelAberto}
          aoFechar={() => setPainelAberto(false)}
          eu={eu}
          momento={momentoDoPainel(tela, retratoJogo)}
          rodadaEmAndamento={retratoJogo.rodada?.estado === "emAndamento"}
          semServidor={!conectado}
          mudo={mudo}
          setMudo={setMudo}
          jogo={jogo}
          aoTrocarNome={abrirTrocarNome}
          trocandoNome={trocarNomeAberto}
          refAvatar={refAvatar}
        />
      )}
    </PaginaDoJogo>
  );
}

function cabecalhoDe(r: Retrato | null, codigo: string): { codigo: string; nomeJogo: string } {
  if (r !== null && "codigo" in r && "nomeJogo" in r)
    return { codigo: r.codigo, nomeJogo: r.nomeJogo };
  return { codigo, nomeJogo: codigo };
}

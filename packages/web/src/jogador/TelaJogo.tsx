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
import { Bloco } from "../componentes/Bloco.tsx";
import { Confirmacao } from "../componentes/Confirmacao.tsx";
import { DisplayCodigo } from "../componentes/Display.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import type { MetaMensagem } from "../conexao/conexao.ts";
import { olaDoJogador } from "../conexao/ola.ts";
import { TelaAtualizeOApp, TelaSemConexao } from "../conexao/TelaDaConexao.tsx";
import { lerToken, trocarToken } from "../conexao/token.ts";
import { useJogo } from "../conexao/useJogo.ts";
import { useSemConexao } from "../conexao/useSemConexao.ts";
import { CabecalhoJogo } from "./CabecalhoJogo.tsx";
import { FormularioCodigo } from "./FormularioCodigo.tsx";
import { ListaJogadores } from "./ListaJogadores.tsx";
import { ModuloAguardando } from "./ModuloAguardando.tsx";
import { ModuloEscalado } from "./ModuloEscalado.tsx";
import { ModuloEspectador } from "./ModuloEspectador.tsx";
import { ModuloFim } from "./ModuloFim.tsx";
import { ModuloResultado } from "./ModuloResultado.tsx";
import { ModuloRodada, type RetratoNaRodada } from "./ModuloRodada.tsx";
import { ModuloSala } from "./ModuloSala.tsx";
import { memoriaDe, registrarRetrato } from "./memoriaDaPagina.ts";
import { TeclaInstalar } from "./TeclaInstalar.tsx";
import { TelaEntrar } from "./TelaEntrar.tsx";
import { mesmoAvatar, type PedidoRenomear, TrocarNome } from "./TrocarNome.tsx";
import { type Tela, telaDoJogador } from "./telaDoJogador.ts";
import {
  CARREGANDO,
  CODIGO_INEXISTENTE,
  ERRO_PROGRAMA,
  NOME_PRODUTO,
  RECARREGAR,
  RECONECTANDO,
  SAIR_DO_JOGO,
  SAIR_JOGO,
  SEM_CONEXAO_CELULAR,
  SEM_CONEXAO_SERVIDOR,
  TROCAR_DEPOIS,
  TROCAR_NOME,
} from "./textos.ts";
import { useFocoDevolvido } from "./useFocoDevolvido.ts";
import "./jogador.css";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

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

function Pagina({ children }: { children: ReactNode }) {
  return (
    <main className="jogador">
      <h1 className="sr-only">{NOME_PRODUTO}</h1>
      {children}
    </main>
  );
}

function naRodada(r: RetratoJogo): r is RetratoNaRodada {
  return r.rodada !== null && r.eu !== null;
}

function JogoConectado({ codigo, WebSocket, urlServidor }: { codigo: string } & Opcoes) {
  const navegar = useNavigate();
  const { tocar, mudo, setMudo } = useSons();
  // Sobe a cada confete pedido por um efeito (virada para `dividido`); o `ModuloResultado` o lê.
  const [confeteExtra, setConfeteExtra] = useState(0);
  /** A recusa `jogoEncerrado` na entrada: mostra o formulário, como o `naoExiste` (§6.2). */
  const [encerrado, setEncerrado] = useState(false);
  /** Chave da `TelaEntrar`: nova a cada "outra pessoa", para os campos começarem limpos. */
  const [chaveEntrar, setChaveEntrar] = useState(0);
  const lista = useRef<HTMLDivElement>(null);
  /** Em volta do módulo do meio: o foco devolvido acha nele o título do bloco do momento. */
  const modulo = useRef<HTMLDivElement>(null);
  const [trocarNomeAberto, setTrocarNomeAberto] = useState(false);
  /** O `renomear` mandado, esperando o retrato com o nome (normalizado) e o avatar novos. */
  const [pedidoRenomear, setPedidoRenomear] = useState<PedidoRenomear | null>(null);
  const [saindo, setSaindo] = useState(false);
  /** Depois de o bloco TROCAR NOME fechar, o foco volta para a tecla que o abriu. */
  const teclaTrocar = useRef<HTMLButtonElement>(null);
  const [focarTrocar, setFocarTrocar] = useState(false);
  /** O pedido é do bloco que está aberto: depois de CANCELAR, a confirmação não fecha o próximo. */
  const blocoEsperando = useRef(false);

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
  const rodadaEmAndamento = retratoJogo?.rodada?.estado === "emAndamento";

  useFocoDevolvido({ lista, titulo: modulo, chave: retrato });

  // Uma rodada em andamento assume o módulo do meio: o bloco fecha e não volta depois dela. Sair
  // da tela do jogo (tirado, fim) também fecha: voltar ao jogo não reabre o bloco esquecido.
  const foraDoJogo = retrato !== null && !retratoJogo;
  const rodadaAssumiu = tela.tipo === "rodada" || tela.tipo === "espectador" || foraDoJogo;
  useEffect(() => {
    if (rodadaAssumiu) setTrocarNomeAberto(false);
  }, [rodadaAssumiu]);
  // A janela "Sair do jogo?" também não sobrevive à saída da tela do jogo: aceito de novo na mesma
  // página, ela não reabre sozinha.
  useEffect(() => {
    if (foraDoJogo) setSaindo(false);
  }, [foraDoJogo]);

  // Sem conexão, o `sair` se perderia: a janela fecha e a tecla trava com o motivo.
  const semServidor = jogo.estado !== "aberta";
  useEffect(() => {
    if (semServidor) setSaindo(false);
  }, [semServidor]);

  // O retrato trouxe o meu nome e avatar pedidos: fecha o bloco e guarda o que veio nele.
  useEffect(() => {
    if (pedidoRenomear === null || eu === null) return;
    if (eu.nome !== pedidoRenomear.nome || !mesmoAvatar(eu.avatar, pedidoRenomear.avatar)) return;
    guardarPerfil({ nome: eu.nome, avatar: eu.avatar });
    setPedidoRenomear(null);
    if (trocarNomeAberto && blocoEsperando.current) {
      setTrocarNomeAberto(false);
      setFocarTrocar(true);
    }
  }, [eu, pedidoRenomear, trocarNomeAberto]);

  useEffect(() => {
    if (!focarTrocar) return;
    setFocarTrocar(false);
    teclaTrocar.current?.focus();
  }, [focarTrocar]);

  // Não apaga o `pedidoRenomear`: o comando já saiu, e o perfil grava quando o retrato confirmar.
  function fecharTrocarNome() {
    setTrocarNomeAberto(false);
    setFocarTrocar(true);
  }
  // D-64: só o escalado (ou quem está na rodada) mantém a tela acesa. No formulário de erro
  // (4404/4410, `jogoEncerrado`), o retrato `jogo` guardado pelo `useJogo` é velho: solta.
  useWakeLock(
    tela.tipo !== "naoExiste" &&
      !encerrado &&
      ((euId !== null && retratoJogo?.escalacao.includes(euId) === true) || tela.tipo === "rodada"),
  );

  const aviso =
    jogo.estado === "reconectando" ? <Aviso tipo="reconectando" texto={RECONECTANDO} /> : null;
  // Em todo `return` daqui (D-85: o FIM e fora do jogo também), logo depois do "Reconectando…". No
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
        <>
          {/* a faixa vazia some pelo CSS (`:empty`): o aviso de versão pode não ter o que mostrar */}
          <div className="jogador-faixa">
            {aviso}
            {versao}
          </div>
          <TelaEntrar
            key={chaveEntrar}
            cabecalho={cabecalhoDe(retrato, codigo)}
            motivo={tela.motivo}
            jogo={jogo}
            aoTrocarPessoa={aoTrocarPessoa}
            aoJogoEncerrado={() => setEncerrado(true)}
          />
        </>
      );
    case "aguardando": {
      const cabecalho = cabecalhoDe(retrato, codigo);
      return (
        <Pagina>
          <Bloco titulo={cabecalho.nomeJogo}>
            <DisplayCodigo codigo={cabecalho.codigo} />
          </Bloco>
          {aviso}
          {versao}
          <ModuloAguardando nome={tela.nome} avatar={tela.avatar} />
        </Pagina>
      );
    }
    case "fim":
      if (retrato?.tipo !== "fim") return null;
      return (
        <Pagina>
          {versao}
          <ModuloFim retrato={retrato} aoVoltar={() => void navegar({ to: "/" })} />
        </Pagina>
      );
  }

  if (retratoJogo === null) return null;
  return (
    <Pagina>
      <CabecalhoJogo
        nomeJogo={retratoJogo.nomeJogo}
        codigo={retratoJogo.codigo}
        eu={eu}
        conectado={jogo.estado === "aberta"}
        mudo={mudo}
        setMudo={setMudo}
      />
      {aviso}
      {versao}
      <div ref={modulo}>{moduloDoMomento(tela, retratoJogo)}</div>
      <ListaJogadores
        retrato={retratoJogo}
        modo={tela.tipo === "rodada" || tela.tipo === "espectador" ? "rodada" : "sala"}
        lista={lista}
      />
      {/* fora da minha rodada (§6.3); com o bloco aberto, ele tem as próprias teclas */}
      {tela.tipo !== "rodada" && tela.tipo !== "trocarNome" && (
        <div className="jogador-teclas">
          {/* o motivo fica embaixo de cada tecla, sem empurrar a outra para a linha de baixo */}
          <div>
            <Tecla
              ref={teclaTrocar}
              cor="cinzaClara"
              motivo={rodadaEmAndamento ? TROCAR_DEPOIS : undefined}
              onClick={() => {
                blocoEsperando.current = false;
                setTrocarNomeAberto(true);
              }}
            >
              {TROCAR_NOME}
            </Tecla>
          </div>
          <div>
            <Tecla
              cor="cinzaClara"
              motivo={semServidor ? SEM_CONEXAO_SERVIDOR : undefined}
              onClick={() => setSaindo(true)}
            >
              {SAIR_DO_JOGO}
            </Tecla>
          </div>
        </div>
      )}
      {/* no pé, só na sala: nunca escalado, na rodada ou assistindo (D-86) */}
      {tela.tipo === "sala" && <TeclaInstalar />}
      <Confirmacao
        aberta={saindo}
        onFechar={() => setSaindo(false)}
        titulo={SAIR_JOGO.titulo}
        consequencia={SAIR_JOGO.consequencia}
        textoConfirmar={SAIR_JOGO.confirmar}
        onConfirmar={() => jogo.enviar({ tipo: "sair" })}
      />
    </Pagina>
  );

  function moduloDoMomento(t: Tela, r: RetratoJogo): ReactNode {
    switch (t.tipo) {
      case "sala":
        return <ModuloSala retrato={r} />;
      case "escalado":
        return <ModuloEscalado />;
      case "espectador":
        return <ModuloEspectador retrato={r} />;
      case "rodada":
        if (!naRodada(r)) return null;
        return (
          <ModuloRodada
            key={r.rodada.id}
            codigo={codigo}
            retrato={r}
            conexaoN={jogo.conexaoN}
            foraDesta={t.foraDesta}
            jogo={jogo}
            tocar={tocar}
          />
        );
      case "resultado":
      case "parada":
        return (
          <ModuloResultado
            key={t.rodadaId}
            codigo={codigo}
            retrato={r}
            tela={t}
            tocar={tocar}
            confeteExtra={confeteExtra}
          />
        );
      case "trocarNome":
        if (eu === null) return null;
        return (
          <TrocarNome
            atual={{ nome: eu.nome, avatar: eu.avatar }}
            jogo={jogo}
            aoPedir={(pedido) => {
              blocoEsperando.current = true;
              setPedidoRenomear(pedido);
            }}
            aoFechar={fecharTrocarNome}
          />
        );
      default:
        return null;
    }
  }
}

function cabecalhoDe(r: Retrato | null, codigo: string): { codigo: string; nomeJogo: string } {
  if (r !== null && "codigo" in r && "nomeJogo" in r)
    return { codigo: r.codigo, nomeJogo: r.nomeJogo };
  return { codigo, nomeJogo: codigo };
}

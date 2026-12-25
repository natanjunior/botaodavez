import { normalizarCodigo, type Retrato } from "@bdv/domain";
import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { apagarPerfil } from "../aparelho/perfil.ts";
import { useSons } from "../aparelho/sons.ts";
import { useVisibilidade } from "../aparelho/useVisibilidade.ts";
import { useWakeLock } from "../aparelho/useWakeLock.ts";
import { Aviso } from "../componentes/Aviso.tsx";
import { Bloco } from "../componentes/Bloco.tsx";
import { DisplayCodigo } from "../componentes/Display.tsx";
import { DisplayMensagem } from "../componentes/DisplayMensagem.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import type { MetaMensagem } from "../conexao/conexao.ts";
import { olaDoJogador } from "../conexao/ola.ts";
import { lerToken, trocarToken } from "../conexao/token.ts";
import { useJogo } from "../conexao/useJogo.ts";
import { CabecalhoJogo } from "./CabecalhoJogo.tsx";
import { FormularioCodigo } from "./FormularioCodigo.tsx";
import { ListaJogadores } from "./ListaJogadores.tsx";
import { ModuloAguardando } from "./ModuloAguardando.tsx";
import { ModuloEscalado } from "./ModuloEscalado.tsx";
import { ModuloEspectador } from "./ModuloEspectador.tsx";
import { ModuloRodada, type RetratoNaRodada } from "./ModuloRodada.tsx";
import { ModuloSala } from "./ModuloSala.tsx";
import { memoriaDe, registrarRetrato } from "./memoriaDaPagina.ts";
import { TelaEntrar } from "./TelaEntrar.tsx";
import { type Tela, telaDoJogador } from "./telaDoJogador.ts";
import {
  CARREGANDO,
  CODIGO_INEXISTENTE,
  E_O_VENCEDOR,
  ERRO_PROGRAMA,
  FIM_DE_JOGO,
  NOME_PRODUTO,
  RECARREGAR,
  RECONECTANDO,
  RODADA_PARADA,
  rodadaN,
} from "./textos.ts";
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
  // Sobe a cada confete pedido por um efeito (virada para `dividido`); a Task 11 lê o valor e o
  // passa ao `ModuloResultado`.
  const [, setConfeteExtra] = useState(0);
  /** A recusa `jogoEncerrado` na entrada: mostra o formulário, como o `naoExiste` (§6.2). */
  const [encerrado, setEncerrado] = useState(false);
  /** Chave da `TelaEntrar`: nova a cada "outra pessoa", para os campos começarem limpos. */
  const [chaveEntrar, setChaveEntrar] = useState(0);
  const lista = useRef<HTMLDivElement>(null);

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
    aoVoltarARede: jogo.retomar,
  });

  const tela = telaDoJogador({
    retrato: jogo.retrato,
    fechamento: jogo.fechamento,
    memoria: memoriaDe(codigo),
    trocarNomeAberto: false,
  });
  const retrato = jogo.retrato;
  const retratoJogo = retrato?.tipo === "jogo" ? retrato : null;
  const euId = retratoJogo?.eu ?? null;
  // D-64: só o escalado (ou quem está na rodada) mantém a tela acesa
  useWakeLock(
    (euId !== null && retratoJogo?.escalacao.includes(euId) === true) || tela.tipo === "rodada",
  );

  const aviso =
    jogo.estado === "reconectando" ? <Aviso tipo="reconectando" texto={RECONECTANDO} /> : null;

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
        <FormularioCodigo inicial={codigo} erro={CODIGO_INEXISTENTE} aoEntrar={aoEntrarCodigo} />
      </Pagina>
    );
  }

  switch (tela.tipo) {
    case "carregando":
      return (
        <Pagina>
          {aviso}
          <p className="jogador-carregando" role="status">
            {CARREGANDO}
          </p>
        </Pagina>
      );
    case "erroPrograma":
      return (
        <Pagina>
          <Aviso
            tipo="alerta"
            texto={ERRO_PROGRAMA}
            acao={<Tecla onClick={() => window.location.reload()}>{RECARREGAR}</Tecla>}
          />
        </Pagina>
      );
    case "entrar":
      return (
        <>
          {aviso && <div className="jogador-faixa">{aviso}</div>}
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
          <ModuloAguardando nome={tela.nome} avatar={tela.avatar} />
        </Pagina>
      );
    }
    case "fim":
      // Task 11: o `ModuloFim`
      return (
        <Pagina>
          <DisplayMensagem tom="vitoria" titulo={FIM_DE_JOGO} />
        </Pagina>
      );
  }

  if (retratoJogo === null) return null;
  const eu = retratoJogo.jogadores.find((j) => j.participacaoId === euId) ?? null;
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
      {moduloDoMomento(tela, retratoJogo)}
      <ListaJogadores
        retrato={retratoJogo}
        modo={tela.tipo === "rodada" || tela.tipo === "espectador" ? "rodada" : "sala"}
        lista={lista}
      />
      {/* Task 10: as teclas TROCAR NOME e SAIR DO JOGO, fora da rodada */}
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
        // Task 11: o `ModuloResultado`, que recebe o `confeteExtra`
        return (
          <Bloco titulo={rodadaN(r.rodada?.numero ?? 0)}>
            <DisplayMensagem
              tom={t.tipo === "parada" ? "parada" : "aguardando"}
              titulo={t.tipo === "parada" ? RODADA_PARADA : E_O_VENCEDOR}
            />
          </Bloco>
        );
      default:
        // `trocarNome` é da Task 10
        return null;
    }
  }
}

function cabecalhoDe(r: Retrato | null, codigo: string): { codigo: string; nomeJogo: string } {
  if (r !== null && "codigo" in r && "nomeJogo" in r)
    return { codigo: r.codigo, nomeJogo: r.nomeJogo };
  return { codigo, nomeJogo: codigo };
}

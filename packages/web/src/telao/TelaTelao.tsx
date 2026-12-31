import { type Retrato, TOKEN_VALIDO } from "@bdv/domain";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { AvisoVersao } from "../aparelho/AvisoVersao.tsx";
import { livreNoTelao, semRodada } from "../aparelho/momento.ts";
import { useAudioLiberado, useSons } from "../aparelho/sons.ts";
import { useWakeLock } from "../aparelho/useWakeLock.ts";
import { AcaoEstado } from "../componentes/AcaoEstado.tsx";
import { Aviso } from "../componentes/Aviso.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import type { MetaMensagem } from "../conexao/conexao.ts";
import { olaDoTelao } from "../conexao/ola.ts";
import { TelaAtualizeOApp, TelaSemConexao } from "../conexao/TelaDaConexao.tsx";
import { useJogo } from "../conexao/useJogo.ts";
import { useSemConexao } from "../conexao/useSemConexao.ts";
import { Confete } from "../jogador/Confete.tsx";
import { chaveDoTelao, memoriaDe, registrarRetrato } from "../jogador/memoriaDaPagina.ts";
import {
  ACOES_SOM,
  CARREGANDO,
  ERRO_PROGRAMA,
  ESTADOS_SOM,
  NOME_PRODUTO,
  RECARREGAR,
  RECONECTANDO,
  SEM_CONEXAO_COMPUTADOR,
} from "../jogador/textos.ts";
import { TelaoFim } from "./TelaoFim.tsx";
import { TelaoParado } from "./TelaoParado.tsx";
import { TelaoParada, TelaoRevelacao } from "./TelaoRevelacao.tsx";
import { TelaoRodada } from "./TelaoRodada.tsx";
import { efeitosDoTelao, telaDoTelao } from "./telaDoTelao.ts";
import { LIGAR_SOM, LINK_INVALIDO, TELA_CHEIA, TELAO_SEM_SOM } from "./textos.ts";
import "./telao.css";

type Opcoes = {
  /** Só os testes passam: o `WebSocketFalso` e o servidor de mentira. */
  WebSocket?: typeof WebSocket | undefined;
  urlServidor?: string | undefined;
};

function Pagina({
  titulo,
  controles,
  children,
}: {
  titulo: string | null;
  /** O som e a tela cheia, na faixa do título. */
  controles?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="telao">
      <div className="telao-topo">
        <h1 className={titulo === null ? "sr-only" : "telao-titulo"}>{titulo ?? NOME_PRODUTO}</h1>
        {controles}
      </div>
      {children}
    </main>
  );
}

/** Os estados fora do jogo (link inválido, erro, sem conexão, versão nova) na escala do telão (DT-20). */
function Estado({ children }: { children: ReactNode }) {
  return (
    <Pagina titulo={null}>
      <div className="telao-estado">{children}</div>
    </Pagina>
  );
}

function LinkInvalido() {
  return (
    <Estado>
      <p>{LINK_INVALIDO}</p>
    </Estado>
  );
}

/** A Fullscreen API, quando existe: TELA CHEIA some em tela cheia e sem ela (DT-16). */
function useTelaCheia(): { disponivel: boolean; cheia: boolean; pedir(): void } {
  const disponivel = typeof document.documentElement.requestFullscreen === "function";
  const [cheia, setCheia] = useState(() => document.fullscreenElement != null);
  useEffect(() => {
    if (!disponivel) return;
    const mudou = () => setCheia(document.fullscreenElement != null);
    document.addEventListener("fullscreenchange", mudou);
    return () => document.removeEventListener("fullscreenchange", mudou);
  }, [disponivel]);
  return {
    disponivel,
    cheia,
    pedir() {
      // recusada (sem gesto, ou o navegador não deixa): a tecla só continua lá
      void document.documentElement.requestFullscreen().catch(() => {});
    },
  };
}

/**
 * O telão (T12, spec §6.9). Só valida o segredo: o `useJogo` mora no `TelaoConectado`, que não
 * monta sem um segredo que passe no `TOKEN_VALIDO` (nenhuma conexão). O segredo nunca vai ao DOM.
 */
export function TelaTelao({
  codigo,
  segredo,
  WebSocket,
  urlServidor,
}: { codigo: string; segredo: string | null } & Opcoes) {
  if (segredo === null || !TOKEN_VALIDO.test(segredo)) return <LinkInvalido />;
  return (
    <TelaoConectado
      // O segredo entra na key: colar o link novo (só o fragmento muda) reabre a conexão.
      key={`${codigo}#${segredo}`}
      codigo={codigo}
      segredo={segredo}
      WebSocket={WebSocket}
      urlServidor={urlServidor}
    />
  );
}

function TelaoConectado({
  codigo,
  segredo,
  WebSocket,
  urlServidor,
}: { codigo: string; segredo: string } & Opcoes) {
  const { tocar, mudo, setMudo } = useSons();
  const { liberado, liberar } = useAudioLiberado();
  const telaCheia = useTelaCheia();
  /** Sobe a cada confete: o da revelação e o da virada para dividido. */
  const [confetes, setConfetes] = useState(0);
  /** A conexão do último retrato: a virada vista só depois de uma queda não é "ao vivo". */
  const conexaoAnterior = useRef<number | null>(null);
  /**
   * A pausa "E O VENCEDOR É…" na tela: ocupa o telão como a rodada (D-85). Mora no `useRevelacao`,
   * dentro do `TelaoRevelacao`, que a conta pelo `aoMudarPausa`; um derivado da `memoria` não
   * serviria, porque o fim da pausa não redesenha esta tela.
   */
  const [revelando, setRevelando] = useState(false);
  const memoria = memoriaDe(chaveDoTelao(codigo));

  function vitoria() {
    tocar("vitoria");
    setConfetes((n) => n + 1);
  }

  const jogo = useJogo({
    codigo,
    ola: olaDoTelao(segredo),
    // no ouvinte, antes do render: a memória já está em dia quando a tela é escolhida
    aoRetrato(r: Retrato, meta: MetaMensagem) {
      const m = memoriaDe(chaveDoTelao(codigo));
      // lido antes do `registrarRetrato`, que o troca pelo novo
      const anterior = m.ultimoRetrato;
      registrarRetrato(m, r, meta);
      const mesmaConexao = conexaoAnterior.current === meta.conexao;
      conexaoAnterior.current = meta.conexao;
      if (!mesmaConexao) return;
      // com a pausa da revelação ainda por vir, quem toca é o `aoRevelar` (com o resultado de então)
      const rodada = r.tipo === "jogo" ? r.rodada : null;
      if (rodada !== null && m.revelar.get(rodada.id) === true && !m.reveladas.has(rodada.id))
        return;
      for (const efeito of efeitosDoTelao(anterior, r)) {
        if (efeito.tipo === "som") tocar(efeito.som);
        else setConfetes((n) => n + 1);
      }
    },
    ...(WebSocket === undefined ? {} : { WebSocket }),
    ...(urlServidor === undefined ? {} : { urlServidor }),
  });

  // a TV ou o notebook que compartilha a tela não apagam (CEN-51); sem `useVisibilidade`
  useWakeLock(true);
  const semConexao = useSemConexao(jogo);

  const tela = telaDoTelao({
    segredo,
    retrato: jogo.retrato,
    fechamento: jogo.fechamento,
    memoria,
  });
  if (tela.tipo === "linkInvalido") return <LinkInvalido />;
  if (tela.tipo === "erroPrograma") {
    return (
      <Estado>
        <Aviso
          tipo="alerta"
          texto={ERRO_PROGRAMA}
          acao={<Tecla onClick={() => window.location.reload()}>{RECARREGAR}</Tecla>}
        />
      </Estado>
    );
  }
  // Depois do link inválido (que o fechamento decide), antes do resto: sem retrato, o app
  // desatualizado ou a T11 (spec E6 §6.5 e §6.6). Com retrato, nada muda.
  if (jogo.retrato === null && jogo.precisaAtualizar) {
    return (
      <Estado>
        <TelaAtualizeOApp codigo={codigo} />
      </Estado>
    );
  }
  if (semConexao.motivo !== null) {
    return (
      <Estado>
        <TelaSemConexao
          texto={SEM_CONEXAO_COMPUTADOR}
          motivo={semConexao.motivo}
          codigo={codigo}
          tentarAgora={semConexao.tentarAgora}
          tentando={semConexao.tentando}
          limiteAte={semConexao.limiteAte}
        />
      </Estado>
    );
  }

  const retrato = jogo.retrato;
  const titulo = retrato !== null && "nomeJogo" in retrato ? retrato.nomeJogo : null;
  const retratoJogo = retrato?.tipo === "jogo" ? retrato : null;

  const controles = (
    <div className="telao-controles">
      {liberado ? (
        <AcaoEstado
          ligado={!mudo}
          acoes={ACOES_SOM}
          estados={ESTADOS_SOM}
          onMudar={(ligado) => setMudo(!ligado)}
        />
      ) : (
        // DT-10: em destaque até liberar o áudio, dentro da margem segura
        <div className="telao-ligar-som">
          <Tecla cor="laranja" altura="g" onClick={liberar}>
            {LIGAR_SOM}
          </Tecla>
          <p>{TELAO_SEM_SOM}</p>
        </div>
      )}
      {telaCheia.disponivel && !telaCheia.cheia && (
        <span className="telao-tela-cheia">
          <Tecla cor="cinzaClara" onClick={telaCheia.pedir}>
            {TELA_CHEIA}
          </Tecla>
        </span>
      )}
    </div>
  );

  return (
    <Pagina titulo={titulo} controles={controles}>
      {jogo.estado === "reconectando" && (
        <div className="telao-aviso">
          <Aviso tipo="reconectando" texto={RECONECTANDO} />
        </div>
      )}
      <AvisoVersao
        livre={livreNoTelao(retrato, revelando)}
        // nem o "Atualize o app" no meio da revelação: ela dura poucos segundos
        semRodada={semRodada(retrato) && !revelando}
        precisaAtualizar={jogo.precisaAtualizar}
      />
      {conteudo()}
      {/* por baixo dos vidros (DT-19) */}
      <div className="telao-confete">
        <Confete disparo={confetes} />
      </div>
    </Pagina>
  );

  function conteudo(): ReactNode {
    switch (tela.tipo) {
      case "carregando":
        return (
          <p className="telao-estado" role="status">
            {CARREGANDO}
          </p>
        );
      case "fim":
        return retrato?.tipo === "fim" ? <TelaoFim retrato={retrato} /> : null;
      case "parado":
        return retratoJogo && <TelaoParado retrato={retratoJogo} origem={window.location.origin} />;
      case "rodada":
        return retratoJogo && <TelaoRodada retrato={retratoJogo} />;
      case "parada":
        return retratoJogo && <TelaoParada retrato={retratoJogo} />;
      case "revelacao":
        return (
          retratoJogo && (
            <TelaoRevelacao
              retrato={retratoJogo}
              rodadaId={tela.rodadaId}
              comPausa={tela.comPausa}
              memoria={memoria}
              aoComecar={() => tocar("rufar")}
              aoVitoria={vitoria}
              aoMudarPausa={setRevelando}
            />
          )
        );
      default:
        return null;
    }
  }
}

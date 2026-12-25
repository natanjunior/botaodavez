import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useMemo } from "react";
import { Aviso } from "../componentes/Aviso.tsx";
import { DisplayLista } from "../componentes/DisplayLista.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import { chaveDaMesa, memoriaDe } from "../jogador/memoriaDaPagina.ts";
import { ERRO_PROGRAMA, RECONECTANDO } from "../jogador/textos.ts";
import { type ApiJogos, criarApiJogos } from "./api.ts";
import { BlocoJogo } from "./BlocoJogo.tsx";
import { BlocoPlacar } from "./BlocoPlacar.tsx";
import { ModuloFimMesa } from "./ModuloFimMesa.tsx";
import { mesaDoOrganizador } from "./mesaDoOrganizador.ts";
import { useTituloDaPagina } from "./PaginaOrganizador.tsx";
import type { Sessao } from "./sessao.ts";
import {
  GRAVACAO_ATRASADA,
  GRAVACAO_FALHOU,
  JOGO_APAGADO,
  JOGO_NAO_EXISTE,
  MESA,
  VOLTAR_AOS_JOGOS,
} from "./textos.ts";
import { useConexaoDaMesa } from "./useConexaoDaMesa.ts";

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
 * sessão (o portão da `PaginaOrganizador`). Os blocos RODADA, PEDIDOS PARA ENTRAR e JOGADORES
 * chegam nas Tasks 10 e 11; aqui, o JOGO, o PLACAR e o fim de jogo.
 */
export function TelaMesa({ codigo, sessao, api, WebSocket, urlServidor }: PropsMesa) {
  const navegar = useNavigate();
  const apiJogos = useMemo(() => api ?? criarApiJogos({ sessao }), [api, sessao]);
  const conexao = useConexaoDaMesa({
    codigo,
    sessao,
    ...(WebSocket === undefined ? {} : { WebSocket }),
    ...(urlServidor === undefined ? {} : { urlServidor }),
  });
  const { jogo, situacao, comandar, recusaGenerica, nomeInvalido, conectada } = conexao;
  const retrato = jogo.retrato;
  // O fim também traz o nome do jogo: o cabeçalho continua com ele (spec §6.4).
  useTituloDaPagina(retrato?.tipo === "jogo" || retrato?.tipo === "fim" ? retrato.nomeJogo : null);

  const voltar = () => void navegar({ to: "/mesa" });
  const teclaVoltar = <Tecla onClick={voltar}>{VOLTAR_AOS_JOGOS}</Tecla>;

  switch (situacao) {
    case "conectando":
      return <DisplayLista rotulo={MESA} itens={[]} vazio="" carregando />;
    case "naoExiste":
      return <Aviso tipo="alerta" texto={JOGO_NAO_EXISTE} acao={teclaVoltar} />;
    case "apagado":
      // O servidor também fecha com 4410 quando o cérebro do jogo é desligado sem o jogo ter
      // sido apagado; até a E7, a mesa diz "apagado" nesse caso raro (spec §6.4).
      return <Aviso tipo="alerta" texto={JOGO_APAGADO} acao={teclaVoltar} />;
    case "erroPrograma":
      return <Aviso tipo="alerta" texto={ERRO_PROGRAMA} acao={teclaVoltar} />;
  }

  const avisos: ReactNode[] = [];
  if (situacao === "reconectando")
    avisos.push(<Aviso key="reconectando" tipo="reconectando" texto={RECONECTANDO} />);
  if (jogo.gravacao === "atrasada")
    avisos.push(<Aviso key="gravacao" tipo="info" texto={GRAVACAO_ATRASADA} />);
  if (jogo.gravacao === "falhou")
    avisos.push(<Aviso key="gravacao" tipo="alerta" texto={GRAVACAO_FALHOU} />);
  if (recusaGenerica !== null)
    avisos.push(<Aviso key="recusa" tipo="alerta" texto={recusaGenerica} />);

  let conteudo: ReactNode = null;
  if (retrato?.tipo === "fim") {
    conteudo = <ModuloFimMesa retrato={retrato} aoVoltar={voltar} />;
  } else if (retrato?.tipo === "jogo") {
    // O "visto por último" não precisa de relógio próprio: cada retrato redesenha.
    const vista = mesaDoOrganizador({
      retrato,
      memoria: memoriaDe(chaveDaMesa(codigo)),
      agora: Date.now(),
      conectada,
    });
    conteudo = (
      <div className="rack">
        <div className="rack-principal">
          {/* RODADA (Task 11), PEDIDOS PARA ENTRAR e JOGADORES (Task 10) */}
        </div>
        <div className="rack-lateral">
          <BlocoJogo
            retrato={retrato}
            api={apiJogos}
            comandar={comandar}
            nomeInvalido={nomeInvalido}
            semConexao={vista.semConexao}
            rodadaEmAndamento={vista.fase === "emAndamento"}
          />
          <BlocoPlacar placar={vista.placar} />
        </div>
      </div>
    );
  }

  return (
    <>
      {avisos}
      {conteudo}
    </>
  );
}

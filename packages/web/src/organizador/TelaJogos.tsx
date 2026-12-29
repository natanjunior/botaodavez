import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AvisoVersao } from "../aparelho/AvisoVersao.tsx";
import { useOnline } from "../aparelho/useOnline.ts";
import { Aviso } from "../componentes/Aviso.tsx";
import { Bloco } from "../componentes/Bloco.tsx";
import { Confirmacao } from "../componentes/Confirmacao.tsx";
import { DisplayLista } from "../componentes/DisplayLista.tsx";
import { LinhaAcao, ListaAcoes } from "../componentes/LinhaAcao.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import { TeclaIcone } from "../componentes/TeclaIcone.tsx";
import { TelaSemConexao } from "../conexao/TelaDaConexao.tsx";
import { SEM_CONEXAO_COMPUTADOR } from "../jogador/textos.ts";
import type { ApiJogos, ErroApi, JogoDaLista } from "./api.ts";
import {
  ABRIR,
  APAGAR,
  apagarJogo,
  CAMPO_NOME_OU_CODIGO,
  comNome,
  consequenciaDeApagar,
  detalheDoJogo,
  MEUS_JOGOS,
  NOME_MUDOU,
  NOVO_JOGO,
  perguntaApagar,
  SEM_JOGOS,
  textoDoErroApi,
} from "./textos.ts";
import "./sidebar-jogos.css";

/**
 * Meus jogos (CEN-02, 04, 55). A lista é lida ao montar e depois de criar e apagar; renomear e
 * encerrar acontecem na mesa, pelo WebSocket, e quem volta de lá remonta a tela. Sem rede antes de a
 * lista chegar, a tela é a T11 (spec E6 §6.6).
 */
export function TelaJogos({ api, aoAbrir }: { api: ApiJogos; aoAbrir(codigo: string): void }) {
  /** `null`: a lista ainda não chegou. */
  const [jogos, setJogos] = useState<JogoDaLista[] | null>(null);
  /** A primeira leitura falhou: sem lista, e nem "carregando" nem "nenhum jogo" seriam verdade. */
  const [semLista, setSemLista] = useState(false);
  /** A primeira leitura não chegou ao servidor: T11. */
  const [semRede, setSemRede] = useState(false);
  const [tentando, setTentando] = useState(false);
  const online = useOnline();
  const [erro, setErro] = useState<string | null>(null);
  const [criando, setCriando] = useState(false);
  const [apagando, setApagando] = useState<ReadonlySet<string>>(new Set());
  /** O jogo da janela de confirmação aberta. */
  const [aApagar, setAApagar] = useState<JogoDaLista | null>(null);
  const [apagados, setApagados] = useState(0);
  const lista = useRef<HTMLDivElement>(null);
  const ultimaLeitura = useRef(0);
  const carregada = useRef(false);

  // `semSessao` não tem aviso: a sessão já é `sem`, e o portão da página mostra o login.
  const avisar = useCallback((falha: ErroApi) => {
    if (falha === "semSessao") return;
    setErro(textoDoErroApi(falha === "confirmacao" ? "outro" : falha));
  }, []);

  const ler = useCallback(async () => {
    const leitura = ++ultimaLeitura.current;
    const resposta = await api.listar();
    // Só a leitura mais nova vale: uma antiga traria de volta a linha recém-apagada.
    if (leitura !== ultimaLeitura.current) return;
    if (resposta.ok) {
      // A primeira leitura que dá certo apaga o aviso de uma falha anterior a ela.
      if (!carregada.current) setErro(null);
      carregada.current = true;
      setJogos(resposta.valor);
      setSemLista(false);
      setSemRede(false);
      return;
    }
    if (resposta.erro === "semSessao") return;
    setSemLista(true);
    const naPrimeira = !carregada.current && resposta.erro === "rede";
    setSemRede(naPrimeira);
    // a T11 já diz o que houve
    if (!naPrimeira) avisar(resposta.erro);
  }, [api, avisar]);

  useEffect(() => {
    void ler();
  }, [ler]);

  // A rede voltou antes de a lista chegar: lê de novo.
  useEffect(() => {
    const aoVoltar = () => {
      if (!carregada.current) void ler();
    };
    window.addEventListener("online", aoVoltar);
    return () => window.removeEventListener("online", aoVoltar);
  }, [ler]);

  async function tentarAgora() {
    setTentando(true);
    await ler();
    setTentando(false);
  }

  // A linha apagada levou o foco embora: ele fica na lista. Quem já foi para outro lugar, fica lá.
  useLayoutEffect(() => {
    if (apagados === 0) return;
    const foco = document.activeElement;
    if (foco === null || foco === document.body) lista.current?.focus();
  }, [apagados]);

  async function criar() {
    setErro(null);
    setCriando(true);
    const resposta = await api.criar();
    if (resposta.ok) {
      // A tecla segue travada: a tela está de saída para a mesa.
      void ler();
      aoAbrir(resposta.valor.codigo);
      return;
    }
    setCriando(false);
    avisar(resposta.erro);
  }

  /**
   * A regra da `Confirmacao` (`trim` e minúsculas) é mais estrita que o `confirmaApagar` do
   * domínio: o que ela aceita o servidor aceita (spec §6.3).
   */
  async function apagar({ codigo }: JogoDaLista, digitado: string) {
    setErro(null);
    setApagando((atual) => new Set(atual).add(codigo));
    const resposta = await api.apagar(codigo, digitado);
    setApagando((atual) => new Set([...atual].filter((outro) => outro !== codigo)));
    if (resposta.ok) {
      setJogos((atual) => atual?.filter((jogo) => jogo.codigo !== codigo) ?? null);
      setApagados((n) => n + 1);
    } else if (resposta.erro === "confirmacao") {
      setErro(NOME_MUDOU);
    } else {
      avisar(resposta.erro);
      return;
    }
    void ler();
  }

  // a lista não tem rodada: recarregar aqui não tira ninguém de nada
  const versao = <AvisoVersao livre semRodada precisaAtualizar={false} />;

  if (jogos === null && (semRede || !online)) {
    return (
      <>
        {versao}
        <TelaSemConexao
          texto={SEM_CONEXAO_COMPUTADOR}
          motivo="rede"
          tentarAgora={() => void tentarAgora()}
          tentando={tentando}
          limiteAte={null}
        />
      </>
    );
  }

  return (
    <Bloco
      titulo={MEUS_JOGOS}
      topo={
        <Tecla cor="laranja" carregando={criando} onClick={() => void criar()}>
          {NOVO_JOGO}
        </Tecla>
      }
    >
      <div className="organizador-pilha">
        {versao}
        {erro !== null && <Aviso tipo="alerta" texto={erro} />}
        {/* `role="group"`: um `<div>` sem papel não pode levar `aria-label`; `<fieldset>` é de formulário */}
        {/* biome-ignore lint/a11y/useSemanticElements: um grupo que só recebe o foco devolvido, sem campos */}
        <div
          role="group"
          tabIndex={-1}
          ref={lista}
          aria-label={MEUS_JOGOS}
          className="organizador-lista"
        >
          {jogos !== null && jogos.length > 0 ? (
            <ListaAcoes rotulo={MEUS_JOGOS}>
              {jogos.map((jogo) => (
                <LinhaAcao
                  key={jogo.codigo}
                  item={{ id: jogo.codigo, nome: jogo.nome, detalhe: detalheDoJogo(jogo) }}
                  acoes={
                    <>
                      <Tecla
                        aria-label={comNome(ABRIR, jogo.nome)}
                        onClick={() => aoAbrir(jogo.codigo)}
                      >
                        {ABRIR}
                      </Tecla>
                      <TeclaIcone
                        icone="remover"
                        cor="cinzaClara"
                        rotulo={apagarJogo(jogo.nome)}
                        carregando={apagando.has(jogo.codigo)}
                        onClick={() => setAApagar(jogo)}
                      />
                    </>
                  }
                />
              ))}
            </ListaAcoes>
          ) : (
            !(jogos === null && semLista) && (
              <DisplayLista
                rotulo={MEUS_JOGOS}
                itens={[]}
                vazio={SEM_JOGOS}
                carregando={jogos === null}
              />
            )
          )}
        </div>
      </div>
      {aApagar !== null && (
        <Confirmacao
          aberta
          onFechar={() => setAApagar(null)}
          titulo={perguntaApagar(aApagar.nome)}
          consequencia={consequenciaDeApagar(aApagar.rodadas)}
          digitar={{ rotulo: CAMPO_NOME_OU_CODIGO, aceitos: [aApagar.nome, aApagar.codigo] }}
          textoConfirmar={APAGAR}
          onConfirmar={(digitado) => void apagar(aApagar, digitado)}
        />
      )}
    </Bloco>
  );
}

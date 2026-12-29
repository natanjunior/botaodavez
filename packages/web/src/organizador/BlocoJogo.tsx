import type { MensagemCliente, Retrato } from "@bdv/domain";
import { type FormEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { Aviso } from "../componentes/Aviso.tsx";
import { Bloco } from "../componentes/Bloco.tsx";
import { CampoTexto } from "../componentes/CampoTexto.tsx";
import { Confirmacao } from "../componentes/Confirmacao.tsx";
import { DisplayCodigo } from "../componentes/Display.tsx";
import { Divisao } from "../componentes/Divisao.tsx";
import { QrCode } from "../componentes/QrCode.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import type { ApiJogos, ErroApi } from "./api.ts";
import {
  ABRIR_TELAO,
  CANCELAR,
  CONSEQUENCIA_TROCAR_LINK,
  COPIAR_LINK,
  COPIAR_LINK_TELAO,
  consequenciaDeEncerrar,
  ENCERRAR,
  ENCERRAR_JOGO,
  FECHAR,
  JOGO,
  LINK_COPIADO,
  LINK_DO_TELAO,
  LINK_PARA_ENTRAR,
  NOME_DO_JOGO,
  NOME_DO_JOGO_INVALIDO,
  PERGUNTA_TROCAR_LINK,
  perguntaEncerrar,
  QR_DO_JOGO,
  RENOMEAR,
  SALVAR,
  TELAO,
  TROCAR,
  TROCAR_LINK_TELAO,
  textoDoErroApi,
} from "./textos.ts";
import "./bloco-jogo.css";

type RetratoJogo = Extract<Retrato, { tipo: "jogo" }>;

const DURACAO_COPIADO_MS = 3000;

/**
 * COPIAR pela Clipboard API, com o "Link copiado" por 3 s. Sem ela (ou com ela recusando),
 * `manual` liga o campo de só leitura com o link selecionado.
 */
function useCopiar() {
  /** Conta as cópias, para cada uma recomeçar os 3 s; 0 = sem aviso. */
  const [copia, setCopia] = useState(0);
  const [manual, setManual] = useState(false);
  const feitas = useRef(0);

  useEffect(() => {
    if (copia === 0) return;
    const espera = setTimeout(() => setCopia(0), DURACAO_COPIADO_MS);
    return () => clearTimeout(espera);
  }, [copia]);

  async function copiar(texto: string) {
    try {
      // Fora de HTTPS o `navigator.clipboard` nem existe: cai no mesmo caminho da recusa.
      await navigator.clipboard.writeText(texto);
      feitas.current += 1;
      setManual(false);
      setCopia(feitas.current);
    } catch {
      setCopia(0);
      setManual(true);
    }
  }

  const fecharCampo = useCallback(() => setManual(false), []);
  return { copiado: copia > 0, manual, copiar, fecharCampo };
}

/** O link para copiar à mão: já focado e selecionado. */
function CampoDoLink({ rotulo, link }: { rotulo: string; link: string }) {
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => {
    campo.current?.focus();
    campo.current?.select();
  }, []);
  return <CampoTexto ref={campo} rotulo={rotulo} value={link} readOnly />;
}

/** O nome do jogo e o RENOMEAR, que abre o campo no próprio bloco (CEN-03). */
function NomeDoJogo({
  nome,
  comandar,
  nomeInvalido,
  semConexao,
}: {
  nome: string;
  comandar: (m: MensagemCliente) => boolean;
  nomeInvalido: number | null;
  semConexao: string | null;
}) {
  /** `null`: fechado. */
  const [edicao, setEdicao] = useState<{ texto: string; erro: boolean } | null>(null);
  /** O último nome enviado e a recusa que já existia nesse instante. */
  const envio = useRef<{ texto: string; marca: number | null } | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const renomear = useRef<HTMLButtonElement>(null);
  const aberto = edicao !== null;
  const estavaAberto = useRef(false);

  useEffect(() => {
    const enviado = envio.current;
    if (enviado === null || nomeInvalido === null || nomeInvalido === enviado.marca) return;
    envio.current = null;
    setEdicao({ texto: enviado.texto, erro: true });
  }, [nomeInvalido]);

  // O foco acompanha a troca: para o campo ao abrir, de volta para RENOMEAR ao fechar.
  useEffect(() => {
    if (aberto) campo.current?.focus();
    else if (estavaAberto.current) renomear.current?.focus();
    estavaAberto.current = aberto;
  }, [aberto]);

  function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (edicao === null || semConexao !== null) return;
    // Sem envio, o campo fica aberto com o texto; o aviso do topo diz o porquê.
    if (!comandar({ tipo: "renomearJogo", nome: edicao.texto })) return;
    // Fecha sem esperar o retrato: o mesmo nome não o muda, e o bloco ficaria preso.
    envio.current = { texto: edicao.texto, marca: nomeInvalido };
    setEdicao(null);
  }

  if (edicao === null) {
    return (
      <div className="jogo-nome">
        <p className="jogo-nome-texto">{nome}</p>
        <Tecla
          ref={renomear}
          motivo={semConexao ?? undefined}
          onClick={() => setEdicao({ texto: nome, erro: false })}
        >
          {RENOMEAR}
        </Tecla>
      </div>
    );
  }

  return (
    <form className="organizador-pilha" noValidate onSubmit={salvar}>
      <CampoTexto
        ref={campo}
        rotulo={NOME_DO_JOGO}
        autoComplete="off"
        value={edicao.texto}
        erro={edicao.erro ? NOME_DO_JOGO_INVALIDO : undefined}
        onChange={(evento) => setEdicao({ ...edicao, texto: evento.target.value })}
      />
      <div className="jogo-teclas">
        <Tecla type="submit" cor="laranja" motivo={semConexao ?? undefined}>
          {SALVAR}
        </Tecla>
        <Tecla cor="cinzaClara" onClick={() => setEdicao(null)}>
          {CANCELAR}
        </Tecla>
      </div>
    </form>
  );
}

/**
 * A divisão TELÃO. O link tem o segredo (D-53): fica só no estado deste componente, e só vai
 * para o DOM no campo de cópia manual, a pedido (D-80).
 */
function Telao({ codigo, api }: { codigo: string; api: ApiJogos }) {
  const [link, setLink] = useState<string | null>(null);
  /** Sem o link, as três teclas ficam travadas com este texto. */
  const [semLink, setSemLink] = useState<string | null>(null);
  const [falhaNaTroca, setFalhaNaTroca] = useState<string | null>(null);
  const [trocando, setTrocando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const { copiado, manual, copiar, fecharCampo } = useCopiar();
  const teclaCopiar = useRef<HTMLButtonElement>(null);
  const idSemLink = useId();

  // `semSessao` não tem texto: o portão da página já troca a mesa pelo login.
  const textoDe = useCallback(
    (erro: ErroApi) =>
      erro === "semSessao" ? null : textoDoErroApi(erro === "confirmacao" ? "outro" : erro),
    [],
  );

  const ler = useCallback(async () => {
    const resposta = await api.linkTelao(codigo);
    setLink(resposta.ok ? resposta.valor.link : null);
    setSemLink(resposta.ok ? null : textoDe(resposta.erro));
  }, [api, codigo, textoDe]);

  useEffect(() => {
    void ler();
  }, [ler]);

  async function trocar() {
    setFalhaNaTroca(null);
    setTrocando(true);
    // O campo aberto mostra o link que vai morrer.
    fecharCampo();
    const resposta = await api.trocarLinkTelao(codigo);
    if (resposta.ok) {
      setLink(resposta.valor.link);
    } else {
      setFalhaNaTroca(textoDe(resposta.erro));
      // A resposta pode ter se perdido com a troca já feita: vale o que o servidor disser.
      await ler();
    }
    setTrocando(false);
  }

  const travas = {
    carregando: trocando || (link === null && semLink === null),
    ...(semLink === null ? {} : { "aria-disabled": true, "aria-describedby": idSemLink }),
  };

  return (
    <Divisao rotulo={TELAO}>
      <div className="organizador-pilha">
        {falhaNaTroca === null ? null : <Aviso tipo="alerta" texto={falhaNaTroca} />}
        <div className="jogo-teclas">
          <Tecla
            {...travas}
            onClick={() => {
              if (link !== null) window.open(link, "_blank", "noopener,noreferrer");
            }}
          >
            {ABRIR_TELAO}
          </Tecla>
          <Tecla
            {...travas}
            ref={teclaCopiar}
            onClick={() => {
              if (link !== null) void copiar(link);
            }}
          >
            {COPIAR_LINK_TELAO}
          </Tecla>
          <Tecla {...travas} cor="cinzaClara" onClick={() => setConfirmando(true)}>
            {TROCAR_LINK_TELAO}
          </Tecla>
        </div>
        {semLink === null ? null : (
          <p id={idSemLink} className="jogo-sem-link">
            {semLink}
          </p>
        )}
        {copiado ? <Aviso tipo="certo" texto={LINK_COPIADO} /> : null}
        {manual && link !== null ? (
          // FECHAR tira o segredo da tela, que pode estar sendo compartilhada (spec E6 §6.9).
          <>
            <CampoDoLink rotulo={LINK_DO_TELAO} link={link} />
            <div className="jogo-teclas">
              <Tecla
                cor="cinzaClara"
                onClick={() => {
                  fecharCampo();
                  // A tecla some junto: o foco volta a quem abriu o campo.
                  teclaCopiar.current?.focus();
                }}
              >
                {FECHAR}
              </Tecla>
            </div>
          </>
        ) : null}
      </div>
      <Confirmacao
        aberta={confirmando}
        onFechar={() => setConfirmando(false)}
        titulo={PERGUNTA_TROCAR_LINK}
        consequencia={CONSEQUENCIA_TROCAR_LINK}
        textoConfirmar={TROCAR}
        onConfirmar={() => void trocar()}
      />
    </Divisao>
  );
}

/** O bloco JOGO da mesa (F1, CEN-02, 03, 54): como entrar, o nome, o telão e o encerrar. */
export function BlocoJogo({
  retrato,
  api,
  comandar,
  nomeInvalido,
  semConexao,
  rodadaEmAndamento,
  origem = window.location.origin,
}: {
  retrato: RetratoJogo;
  api: ApiJogos;
  comandar: (m: MensagemCliente) => boolean;
  nomeInvalido: number | null;
  semConexao: string | null;
  rodadaEmAndamento: boolean;
  origem?: string;
}) {
  const { codigo, nomeJogo } = retrato;
  const linkJogadores = `${origem}/${codigo}`;
  const { copiado, manual, copiar } = useCopiar();
  const [encerrando, setEncerrando] = useState(false);

  return (
    <Bloco titulo={JOGO}>
      <div className="organizador-pilha">
        <div className="jogo-entrada">
          <DisplayCodigo codigo={codigo} />
          <QrCode valor={linkJogadores} rotulo={QR_DO_JOGO} />
        </div>
        <p className="jogo-link">{linkJogadores}</p>
        <div className="jogo-teclas">
          <Tecla onClick={() => void copiar(linkJogadores)}>{COPIAR_LINK}</Tecla>
        </div>
        {copiado ? <Aviso tipo="certo" texto={LINK_COPIADO} /> : null}
        {manual ? <CampoDoLink rotulo={LINK_PARA_ENTRAR} link={linkJogadores} /> : null}
        <NomeDoJogo
          nome={nomeJogo}
          comandar={comandar}
          nomeInvalido={nomeInvalido}
          semConexao={semConexao}
        />
        <Telao codigo={codigo} api={api} />
        <div className="jogo-teclas">
          <Tecla
            cor="cinzaClara"
            motivo={semConexao ?? undefined}
            onClick={() => setEncerrando(true)}
          >
            {ENCERRAR_JOGO}
          </Tecla>
        </div>
      </div>
      <Confirmacao
        aberta={encerrando}
        onFechar={() => setEncerrando(false)}
        titulo={perguntaEncerrar(nomeJogo)}
        consequencia={consequenciaDeEncerrar(rodadaEmAndamento)}
        textoConfirmar={ENCERRAR}
        onConfirmar={() => comandar({ tipo: "encerrar" })}
      />
    </Bloco>
  );
}

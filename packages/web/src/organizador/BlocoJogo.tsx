import type { MensagemCliente, Retrato } from "@bdv/domain";
import { type FormEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { Aviso } from "../componentes/Aviso.tsx";
import { Bloco } from "../componentes/Bloco.tsx";
import { CampoTexto } from "../componentes/CampoTexto.tsx";
import { Confirmacao } from "../componentes/Confirmacao.tsx";
import { DisplayCodigo } from "../componentes/Display.tsx";
import { Divisao } from "../componentes/Divisao.tsx";
import { focar } from "../componentes/foco.ts";
import { QrCode } from "../componentes/QrCode.tsx";
import { Tecla } from "../componentes/Tecla.tsx";
import type { ApiJogos, ErroApi } from "./api.ts";
import { baixarQr } from "./baixarQr.ts";
import {
  ABRIR_TELAO,
  BAIXAR_QR_CODE,
  CANCELAR,
  CODIGO_COPIADO,
  CODIGO_DO_JOGO,
  CONSEQUENCIA_TROCAR_LINK,
  COPIAR_CODIGO,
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
    focar(campo.current);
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
    if (aberto) focar(campo.current);
    else if (estavaAberto.current) focar(renomear.current);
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
        <h3 className="jogo-nome-texto">{nome}</h3>
        <Tecla
          ref={renomear}
          cor="cinzaClara"
          altura="p"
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

/** O motivo das teclas que dependem do link enquanto ele não chega ou falhou. */
type Travas = { carregando: boolean } | { "aria-disabled": true; "aria-describedby": string };

/**
 * O contêiner TELÃO. O link tem o segredo (D-53): fica só no estado do `BlocoJogo`, e só vai
 * para o DOM no campo de cópia manual, a pedido (D-80).
 */
function Telao({
  link,
  travas,
  semLink,
  idSemLink,
  trocar,
  falhaNaTroca,
}: {
  link: string | null;
  travas: Travas;
  /** Sem o link, as três teclas ficam travadas com este texto. */
  semLink: string | null;
  idSemLink: string;
  trocar(): Promise<void>;
  falhaNaTroca: string | null;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const { copiado, manual, copiar, fecharCampo } = useCopiar();
  const teclaCopiar = useRef<HTMLButtonElement>(null);

  return (
    <Divisao rotulo={TELAO}>
      <div className="organizador-pilha jogo-telao">
        {falhaNaTroca === null ? null : <Aviso tipo="alerta" texto={falhaNaTroca} />}
        <Tecla
          {...travas}
          cor="cinzaClara"
          className="jogo-tecla-larga"
          onClick={() => {
            if (link !== null) window.open(link, "_blank", "noopener,noreferrer");
          }}
        >
          {ABRIR_TELAO}
        </Tecla>
        <Tecla
          {...travas}
          ref={teclaCopiar}
          cor="cinzaClara"
          className="jogo-tecla-larga"
          onClick={() => {
            if (link !== null) void copiar(link);
          }}
        >
          {COPIAR_LINK_TELAO}
        </Tecla>
        <Tecla
          {...travas}
          cor="cinzaClara"
          className="jogo-tecla-larga"
          onClick={() => setConfirmando(true)}
        >
          {TROCAR_LINK_TELAO}
        </Tecla>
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
                  focar(teclaCopiar.current);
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
        onConfirmar={() => {
          fecharCampo();
          void trocar();
        }}
      />
    </Divisao>
  );
}

/**
 * A coluna JOGO da mesa (R1 §7.5; F1, CEN-02, 03, 54), na ordem: o nome com RENOMEAR, o código
 * (um só), o QR com COPIAR LINK, COPIAR CÓDIGO e BAIXAR QR CODE, o endereço em texto, o contêiner
 * TELÃO e, depois da divisão, ENCERRAR JOGO em perigo. O link dos celulares é `<origem>/<codigo>`.
 */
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
  const [link, setLink] = useState<string | null>(null);
  /** O `GET` falhou: o texto do erro, nas teclas do TELÃO. */
  const [semLink, setSemLink] = useState<string | null>(null);
  const [trocando, setTrocando] = useState(false);
  const [falhaNaTroca, setFalhaNaTroca] = useState<string | null>(null);
  const [encerrando, setEncerrando] = useState(false);
  const copiaLink = useCopiar();
  const copiaCodigo = useCopiar();
  const idSemLink = useId();

  // `semSessao` não tem texto: o portão da página já troca a mesa pelo login.
  const textoDe = useCallback(
    (erro: ErroApi) =>
      erro === "semSessao" ? null : textoDoErroApi(erro === "confirmacao" ? "outro" : erro),
    [],
  );

  const ler = useCallback(async () => {
    const resposta = await api.linkTelao(codigo);
    setLink(resposta.ok ? resposta.valor : null);
    setSemLink(resposta.ok ? null : textoDe(resposta.erro));
  }, [api, codigo, textoDe]);

  useEffect(() => {
    void ler();
  }, [ler]);

  async function trocar() {
    setFalhaNaTroca(null);
    setTrocando(true);
    const resposta = await api.trocarLinkTelao(codigo);
    if (resposta.ok) {
      setLink(resposta.valor);
    } else {
      setFalhaNaTroca(textoDe(resposta.erro));
      // A resposta pode ter se perdido com a troca já feita: vale o que o servidor disser.
      await ler();
    }
    setTrocando(false);
  }

  const travasTelao: Travas =
    semLink === null
      ? { carregando: trocando || link === null }
      : { "aria-disabled": true, "aria-describedby": idSemLink };

  return (
    <Bloco titulo={JOGO}>
      <div className="organizador-pilha">
        <NomeDoJogo
          nome={nomeJogo}
          comandar={comandar}
          nomeInvalido={nomeInvalido}
          semConexao={semConexao}
        />
        <div className="jogo-codigo">
          <DisplayCodigo codigo={codigo} semLegivel />
        </div>
        <div className="jogo-entrada">
          <QrCode valor={linkJogadores} rotulo={QR_DO_JOGO} tamanho={160} />
          <div className="jogo-copiar">
            <Tecla
              altura="p"
              className="jogo-tecla-larga"
              onClick={() => void copiaLink.copiar(linkJogadores)}
            >
              {COPIAR_LINK}
            </Tecla>
            <Tecla
              altura="p"
              className="jogo-tecla-larga"
              onClick={() => void copiaCodigo.copiar(codigo)}
            >
              {COPIAR_CODIGO}
            </Tecla>
            <Tecla
              altura="p"
              className="jogo-tecla-larga"
              onClick={() => void baixarQr(codigo, linkJogadores).catch(() => {})}
            >
              {BAIXAR_QR_CODE}
            </Tecla>
          </div>
        </div>
        <p className="jogo-link">{linkJogadores}</p>
        {copiaLink.copiado ? <Aviso tipo="certo" texto={LINK_COPIADO} /> : null}
        {copiaCodigo.copiado ? <Aviso tipo="certo" texto={CODIGO_COPIADO} /> : null}
        {copiaLink.manual ? (
          <CampoDoLink rotulo={LINK_PARA_ENTRAR} link={linkJogadores} />
        ) : null}
        {copiaCodigo.manual ? <CampoDoLink rotulo={CODIGO_DO_JOGO} link={codigo} /> : null}
        <Telao
          link={link}
          travas={travasTelao}
          semLink={semLink}
          idSemLink={idSemLink}
          trocar={trocar}
          falhaNaTroca={falhaNaTroca}
        />
        <hr className="jogo-divisao" />
        <Tecla
          cor="perigo"
          className="jogo-tecla-larga"
          motivo={semConexao ?? undefined}
          onClick={() => setEncerrando(true)}
        >
          {ENCERRAR_JOGO}
        </Tecla>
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

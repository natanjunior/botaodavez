import {
  CONFIG_JOGO_PADRAO,
  type MensagemCliente,
  type Resposta,
  type RodadaVisivel,
} from "@bdv/domain";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { abasDaPagina } from "../aparelho/abas.ts";
import { lerSonda } from "../aparelho/sonda.ts";
import type { Som } from "../aparelho/sons.ts";
import type { EstadoBotao } from "../componentes/BotaoRodada.tsx";
import type { RecusaContada } from "../conexao/useJogo.ts";
import { decidirToque, decidirVolta, type FaseLocal, restanteDoAmarelo } from "./medicao.ts";
import { memoriaDe, type RespostaLocal } from "./memoriaDaPagina.ts";

export type RodadaDoJogador = {
  /** espera | amarelo | verde | apertou | queimou | naoApertou */
  estado: EstadoBotao;
  /** O meu tempo, se houver. */
  tempoMs: number | null;
  /** `instante` é o `timeStamp` do `pointerdown`, na base do `performance.now()`. */
  apertar(instante: number): void;
};

/**
 * Quanto a página recém-aberta fora desta rodada espera as outras abas dizerem que estão
 * jogando (T6): sem nenhuma ocupada, ela manda `naoApertou` e o resultado não espera por ela.
 */
export const ESPERA_OUTRAS_ABAS_MS = 300;

type Timer = ReturnType<typeof setTimeout>;
type Timers = {
  amarelo?: Timer | undefined;
  quadro?: number | undefined;
  limite?: Timer | undefined;
};

/**
 * A rodada no celular (spec §6.6): amarelo contado da chegada, verde no quadro, o toque pelo
 * carimbo e a página oculta (D-58). A fase e o `inicioVerde` moram em refs (o carimbo também na
 * memória da página, para uma remontagem); o estado do React só serve ao desenho.
 */
export function useRodadaJogador(p: {
  codigo: string;
  rodada: RodadaVisivel;
  eu: string;
  // sem `chegada`: o hook lê memoriaDe(codigo).chegadaDaRodada.get(rodada.id) (Task 5)
  conexaoN: number;
  foraDesta: boolean;
  enviar(m: MensagemCliente): boolean;
  ultimaRecusa: RecusaContada | null;
  tocar(som: Som): void;
  /** Padrão `CONFIG_JOGO_PADRAO.limiteVerdeMs`. */
  limiteVerdeMs?: number;
}): RodadaDoJogador {
  // as props são lidas na hora do timer, do toque ou do evento
  const atual = useRef(p);
  atual.current = p;
  const limiteVerdeMs = p.limiteVerdeMs ?? CONFIG_JOGO_PADRAO.limiteVerdeMs;
  const limite = useRef(limiteVerdeMs);
  limite.current = limiteVerdeMs;

  const fase = useRef<FaseLocal>("espera");
  const inicioVerde = useRef<number | null>(null);
  const oculta = useRef(false);
  const ocultaNoVerde = useRef(false);
  const timers = useRef<Timers>({});
  /** O `n` da última recusa já vista (no envio ou tratada): só uma mais nova fala da resposta. */
  const recusaVista = useRef(p.ultimaRecusa?.n ?? 0);

  const [faseDesenhada, setFaseDesenhada] = useState<FaseLocal>(() => {
    if (!deveComecar(p)) return "espera";
    return verdeGuardado(p) === undefined ? "amarelo" : "verde";
  });
  // só para redesenhar depois de guardar uma resposta (ela mora na memória da página)
  const [, setVersao] = useState(0);

  const cancelar = useCallback(() => {
    const t = timers.current;
    if (t.amarelo !== undefined) clearTimeout(t.amarelo);
    if (t.quadro !== undefined) cancelAnimationFrame(t.quadro);
    if (t.limite !== undefined) clearTimeout(t.limite);
    timers.current = {};
  }, []);

  const registrar = useCallback(
    (resposta: Resposta) => {
      const { codigo, rodada, eu, conexaoN, tocar, ultimaRecusa } = atual.current;
      const memoria = memoriaDe(codigo);
      if (memoria.respostas.has(rodada.id)) return; // CEN-35
      cancelar();
      fase.current = "fim";
      // o servidor já decidiu (§6.6): nada a guardar nem a enviar
      if (rodada.respostas[eu] !== undefined) return;
      const local: RespostaLocal = { resposta, confirmada: false, enviadaNaConexao: null };
      memoria.respostas.set(rodada.id, local);
      recusaVista.current = ultimaRecusa?.n ?? 0;
      // falso (socket fechado ou `ola` pendente): sai no reenvio do primeiro retrato da conexão nova
      if (atual.current.enviar({ tipo: "responder", rodadaId: rodada.id, resposta }))
        local.enviadaNaConexao = conexaoN;
      const sonda = lerSonda();
      if (sonda !== undefined) sonda.respostas++;
      // só depois de guardar: o som nunca vem antes da resposta existir
      if (resposta.tipo === "queimou") tocar("queimou");
      setFaseDesenhada("fim");
      setVersao((v) => v + 1);
    },
    [cancelar],
  );

  /** Passa a verde contando do carimbo `inicio` e agenda o limite do não apertou a partir dele. */
  const ficarVerde = useCallback(
    (inicio: number) => {
      inicioVerde.current = inicio;
      fase.current = "verde";
      setFaseDesenhada("verde");
      // CEN-32; se atrasar, o toque depois do limite já é `naoApertou` pelo carimbo
      timers.current.limite = setTimeout(
        () => {
          timers.current.limite = undefined;
          registrar({ tipo: "naoApertou" });
        },
        Math.max(0, inicio + limite.current - performance.now()),
      );
    },
    [registrar],
  );

  const comecarVerde = useCallback(() => {
    timers.current.amarelo = undefined;
    timers.current.quadro = requestAnimationFrame((t) => {
      timers.current.quadro = undefined;
      const { codigo, rodada } = atual.current;
      const memoria = memoriaDe(codigo);
      const inicio = memoria.inicioVerde.get(rodada.id) ?? t;
      memoria.inicioVerde.set(rodada.id, inicio);
      flushSync(() => ficarVerde(inicio));
    });
  }, [ficarVerde]);

  /** Agenda o resto do amarelo, contado da chegada que a memória guarda. Nenhum som aqui. */
  const agendarAmarelo = useCallback(() => {
    const { codigo, rodada } = atual.current;
    const chegada = chegadaDa(codigo, rodada.id);
    const restante = restanteDoAmarelo({
      duracaoAmareloMs: rodada.duracaoAmareloMs,
      chegada,
      agora: performance.now(),
    });
    timers.current.amarelo = setTimeout(comecarVerde, restante);
  }, [comecarVerde]);

  const rodadaId = p.rodada.id;
  const emAndamento = p.rodada.estado === "emAndamento";
  // de layout: a fase tem de estar pronta no commit que desenha o amarelo. Num efeito passivo, um
  // toque nesse intervalo era ignorado e ainda gastava a vez do botão (a rodada inteira).
  useLayoutEffect(() => {
    inicioVerde.current = null;
    oculta.current = false;
    ocultaNoVerde.current = false;
    if (atual.current.rodada.respostas[atual.current.eu] !== undefined || atual.current.foraDesta) {
      // o servidor já decidiu, ou a página recém-aberta ficou fora desta rodada (D-65)
      fase.current = "fim";
      setFaseDesenhada("fim");
    } else if (deveComecar(atual.current)) {
      const guardado = verdeGuardado(atual.current);
      if (guardado !== undefined) {
        // remontagem depois do verde: ele já foi visto, nada de amarelo nem de verde novo
        ficarVerde(guardado);
      } else {
        fase.current = "amarelo";
        setFaseDesenhada("amarelo");
        agendarAmarelo();
      }
    } else if (!emAndamento) {
      // CEN-36: rodada parada (ou fechada) sem toque possível
      fase.current = "fim";
      setFaseDesenhada("fim");
    } else {
      fase.current = memoriaDe(atual.current.codigo).respostas.has(rodadaId) ? "fim" : "espera";
      setFaseDesenhada(fase.current);
    }
    return cancelar;
  }, [rodadaId, emAndamento, agendarAmarelo, ficarVerde, cancelar]);

  // T6: a página recém-aberta fora desta rodada não segura o resultado. Se nenhuma outra aba
  // deste navegador está jogando (D-65), manda `naoApertou` uma vez; a tela continua "fora desta".
  // Guardada como resposta local: o reenvio da conexão nova e a recusa `respostaDuplicada` (de
  // outra aba que mandou junto) seguem o caminho de sempre, sem aviso.
  useEffect(() => {
    const inicial = atual.current;
    if (!inicial.foraDesta || !podeMandarForaDesta(inicial)) return;
    let viva = true;
    void abasDaPagina()
      .perguntarOcupada(ESPERA_OUTRAS_ABAS_MS)
      .then((ocupada) => {
        const agora = atual.current;
        if (!viva || ocupada || agora.rodada.id !== rodadaId || !podeMandarForaDesta(agora)) return;
        const resposta: Resposta = { tipo: "naoApertou" };
        const local: RespostaLocal = { resposta, confirmada: false, enviadaNaConexao: null };
        memoriaDe(agora.codigo).respostas.set(rodadaId, local);
        recusaVista.current = agora.ultimaRecusa?.n ?? 0;
        if (agora.enviar({ tipo: "responder", rodadaId, resposta }))
          local.enviadaNaConexao = agora.conexaoN;
        setVersao((v) => v + 1);
      });
    return () => {
      viva = false;
    };
  }, [rodadaId]);

  // O servidor vence (§6.6) e a confirmação da resposta local
  const { rodada, ultimaRecusa, conexaoN } = p;
  useEffect(() => {
    const { codigo, eu } = atual.current;
    const memoria = memoriaDe(codigo);
    // uma rodada só por vez: as respostas de outras rodadas já não estão em andamento
    for (const [id, outra] of memoria.respostas) if (id !== rodada.id) outra.confirmada = true;
    if (rodada.respostas[eu] !== undefined) {
      cancelar();
      fase.current = "fim";
      setFaseDesenhada("fim");
    }
    const local = memoria.respostas.get(rodada.id);
    if (local === undefined || local.confirmada) return;
    if (
      rodada.respostas[eu] !== undefined ||
      rodada.respondeu.includes(eu) ||
      rodada.estado !== "emAndamento"
    ) {
      local.confirmada = true;
      return;
    }
    if (ultimaRecusa === null || ultimaRecusa.n <= recusaVista.current) return;
    recusaVista.current = ultimaRecusa.n;
    if (local.enviadaNaConexao === null) return; // a recusa não é desta resposta
    if (RECUSAS_QUE_CONFIRMAM.has(ultimaRecusa.codigo)) local.confirmada = true;
    else if (ultimaRecusa.codigo === "respostaInvalida" || ultimaRecusa.codigo === "semPermissao")
      console.warn(`recusa ${ultimaRecusa.codigo}`);
  }, [rodada, ultimaRecusa, cancelar]);

  // Reenvio (CEN-37, 39): só num retrato novo; o `aberta` da conexão não muda estas dependências
  useEffect(() => {
    const { codigo, eu, enviar } = atual.current;
    const local = memoriaDe(codigo).respostas.get(rodada.id);
    if (local === undefined || local.confirmada) return;
    if (local.enviadaNaConexao !== null && conexaoN <= local.enviadaNaConexao) return;
    if (rodada.estado !== "emAndamento" || rodada.respondeu.includes(eu)) return;
    if (rodada.respostas[eu] !== undefined) return;
    recusaVista.current = atual.current.ultimaRecusa?.n ?? 0;
    if (enviar({ tipo: "responder", rodadaId: rodada.id, resposta: local.resposta }))
      local.enviadaNaConexao = conexaoN;
  }, [conexaoN, rodada]);

  // D-58: oculta cancela os timers; a volta decide com a chegada da memória (nunca a do último retrato)
  useEffect(() => {
    const aoMudar = () => {
      if (fase.current !== "amarelo" && fase.current !== "verde") return;
      if (document.visibilityState === "hidden") {
        if (oculta.current) return;
        oculta.current = true;
        ocultaNoVerde.current = fase.current === "verde";
        cancelar();
        return;
      }
      if (!oculta.current) return;
      oculta.current = false;
      const { codigo, rodada } = atual.current;
      const volta = decidirVolta({
        fase: fase.current,
        ocultaNoVerde: ocultaNoVerde.current,
        chegada: chegadaDa(codigo, rodada.id),
        duracaoAmareloMs: rodada.duracaoAmareloMs,
        agora: performance.now(),
      });
      if (volta === "continua") agendarAmarelo();
      else if (volta === "naoApertou") registrar({ tipo: "naoApertou" });
    };
    document.addEventListener("visibilitychange", aoMudar);
    return () => document.removeEventListener("visibilitychange", aoMudar);
  }, [agendarAmarelo, cancelar, registrar]);

  const apertar = useCallback(
    (instante: number) => {
      const { rodada: r, eu, foraDesta } = atual.current;
      if (r.respostas[eu] !== undefined || foraDesta) return;
      const resposta = decidirToque({
        fase: fase.current,
        inicioVerde: inicioVerde.current,
        instante,
        limiteVerdeMs: limite.current,
      });
      if (resposta !== null) registrar(resposta);
    },
    [registrar],
  );

  // o display segue o servidor quando ele traz a minha resposta; a local só vale sem ela
  const servidor = p.rodada.respostas[p.eu];
  const local = memoriaDe(p.codigo).respostas.get(p.rodada.id)?.resposta ?? null;
  if (servidor === undefined && local === null && p.foraDesta)
    return { estado: "naoApertou", tempoMs: null, apertar };
  return { ...estadoExposto(servidor ?? local, faseDesenhada), apertar };
}

/** Recusas que dizem que a resposta já não precisa sair (o servidor a tem, ou não a aceita mais). */
const RECUSAS_QUE_CONFIRMAM: ReadonlySet<RecusaContada["codigo"]> = new Set([
  "respostaDuplicada",
  "rodadaFechada",
  "semRodada",
  "naoEscalado",
]);

/** A rodada ainda espera a minha resposta, e esta página não tem nenhuma guardada. */
function podeMandarForaDesta(p: { codigo: string; rodada: RodadaVisivel; eu: string }): boolean {
  return (
    p.rodada.estado === "emAndamento" &&
    p.rodada.respostas[p.eu] === undefined &&
    !p.rodada.respondeu.includes(p.eu) &&
    !memoriaDe(p.codigo).respostas.has(p.rodada.id)
  );
}

function deveComecar(p: {
  codigo: string;
  rodada: RodadaVisivel;
  eu: string;
  foraDesta: boolean;
}): boolean {
  return (
    p.rodada.estado === "emAndamento" &&
    p.rodada.respostas[p.eu] === undefined &&
    !memoriaDe(p.codigo).respostas.has(p.rodada.id) &&
    !p.foraDesta
  );
}

/** O carimbo do primeiro quadro verde desta rodada, se a página já a viu verde. */
function verdeGuardado(p: { codigo: string; rodada: RodadaVisivel }): number | undefined {
  return memoriaDe(p.codigo).inicioVerde.get(p.rodada.id);
}

/**
 * A chegada da rodada (o `aoRetrato` grava antes do render). Se faltar, vale a de agora, gravada
 * na memória para uma remontagem não recomeçar o amarelo.
 */
function chegadaDa(codigo: string, rodadaId: string): number {
  const memoria = memoriaDe(codigo);
  let chegada = memoria.chegadaDaRodada.get(rodadaId);
  if (chegada === undefined) {
    chegada = performance.now();
    memoria.chegadaDaRodada.set(rodadaId, chegada);
  }
  return chegada;
}

function estadoExposto(
  local: Resposta | null,
  fase: FaseLocal,
): { estado: EstadoBotao; tempoMs: number | null } {
  if (local?.tipo === "tempo") return { estado: "apertou", tempoMs: local.ms };
  if (local !== null) return { estado: local.tipo, tempoMs: null };
  // `fim` sem resposta só na rodada parada ou fechada: o botão volta ao neutro
  return { estado: fase === "fim" ? "espera" : fase, tempoMs: null };
}

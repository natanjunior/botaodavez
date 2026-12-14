import { type ComponentType, memo, useEffect, useRef, useState } from "react";
import { CREDITOS, ESTILOS_AVATAR, NOME_ESTILO } from "@/componentes/avatar/estilos";
import { Tecla } from "@/componentes/Tecla";
import { abrirRevisao, type Marca } from "./revisao";
import { type IdSecao, type PropsConteudo, SECOES, Secao } from "./Secao";
import { Botao } from "./secoes/Botao";
import { Bege as CompararBege, Rotulo } from "./secoes/Comparar";
import { Displays } from "./secoes/Displays";
import { Encaixes } from "./secoes/Encaixes";
import { Entradas } from "./secoes/Entradas";
import { Estrutura } from "./secoes/Estrutura";
import { Leitura } from "./secoes/Leitura";
import { Material } from "./secoes/Material";
import { Montagem } from "./secoes/Montagem";
import { Teclas } from "./secoes/Teclas";
import "./Vitrine.css";

const MARCA_VAZIA: Marca = { v: "", nota: "", escolha: [] };

/** Quem ignora as propriedades não é redesenhado a cada letra de um comentário. */
const parada = (Conteudo: ComponentType) => memo(Conteudo, () => true);

/** O que cada seção mostra: uma linha nova em SECOES não compila sem a sua aqui. */
const CONTEUDO: Record<IdSecao, ComponentType<PropsConteudo>> = {
  botao: Botao,
  bege: CompararBege,
  rotulo: Rotulo,
  material: parada(Material),
  teclas: parada(Teclas),
  entradas: parada(Entradas),
  estrutura: parada(Estrutura),
  displays: parada(Displays),
  leitura: parada(Leitura),
  montagem: parada(Montagem),
  encaixes: parada(Encaixes),
};

type Tema = "sistema" | "light" | "dark";
type Bege = "claro" | "amarelado";
type Visao = "normal" | "deuteranopia" | "protanopia";

/** Machado 2009, intensidade 1,0: uma linha por cor (R, G, B) e a do alfa. */
const MATRIZES: Record<Exclude<Visao, "normal">, string> = {
  deuteranopia:
    "0.367322 0.860646 -0.227968 0 0  0.280085 0.672501 0.047413 0 0  -0.011820 0.042940 0.968881 0 0  0 0 0 1 0",
  protanopia:
    "0.152286 1.052583 -0.204868 0 0  0.114503 0.786281 0.099216 0 0  -0.003882 -0.048116 1.051998 0 0  0 0 0 1 0",
};

/** "Sistema" devolve o data-theme que a página tinha: o visualizador do artefato também o usa. */
function useTema() {
  const [tema, setTema] = useState<Tema>("sistema");
  const original = useRef<string | null>(null);
  function mudar(novo: Tema) {
    const raiz = document.documentElement;
    if (tema === "sistema") original.current = raiz.getAttribute("data-theme");
    const valor = novo === "sistema" ? original.current : novo;
    if (valor === null) raiz.removeAttribute("data-theme");
    else raiz.setAttribute("data-theme", valor);
    setTema(novo);
  }
  return [tema, mudar] as const;
}

function useBege() {
  const [bege, setBege] = useState<Bege>("claro");
  function mudar(novo: Bege) {
    document.documentElement.setAttribute("data-bege", novo);
    setBege(novo);
  }
  return [bege, mudar] as const;
}

const CONECTANDO = "Conectando…";
const SO_NAVEGADOR = "Salvando só neste navegador.";
const NAO_SALVOU = "Não consegui salvar. Use Copiar revisão, no fim da página.";
const FALTOU_PARTE =
  "Uma parte não foi salva. Tento de novo quando você mudar algo, ou use Copiar revisão.";
const ESPERA_AVISO_MS = 10_000;

function useRevisao() {
  const [marcas, setMarcas] = useState<Record<string, Marca>>({});
  const [aviso, setAviso] = useState(() => (window.claude ? CONECTANDO : SO_NAVEGADOR));
  const compartilhada = useRef(false);
  const emAndamento = useRef(0);
  const revisao = useRef<ReturnType<typeof abrirRevisao>>(undefined);

  useEffect(() => {
    let primeira = true;
    // Só troca o "Conectando": um aviso de falha que já esteja na tela continua valendo.
    const avisarLocal = () => setAviso((atual) => (atual === CONECTANDO ? SO_NAVEGADOR : atual));
    const demora = setTimeout(avisarLocal, ESPERA_AVISO_MS);
    const aberta = abrirRevisao(
      (r) => {
        setMarcas(r.marcas);
        compartilhada.current = r.compartilhada;
        if (!primeira) {
          clearTimeout(demora);
          if (r.compartilhada) setAviso("Salvamento automático ligado.");
          else avisarLocal();
        }
        primeira = false;
      },
      () => setAviso(FALTOU_PARTE),
    );
    revisao.current = aberta;
    return () => {
      clearTimeout(demora);
      aberta.fechar();
    };
  }, []);

  function marcar(secao: IdSecao, mudanca: Partial<Marca>) {
    const marca = { ...(marcas[secao] ?? MARCA_VAZIA), ...mudanca };
    setMarcas((atuais) => ({ ...atuais, [secao]: marca }));
    if (compartilhada.current) setAviso("Salvando…");
    emAndamento.current += 1;
    revisao.current
      ?.salvar(secao, marca)
      .then(
        () => true,
        () => false,
      )
      .then((salvou) => {
        emAndamento.current -= 1;
        if (!salvou) setAviso(compartilhada.current ? FALTOU_PARTE : NAO_SALVOU);
        // Com outro salvamento em andamento, ainda há texto mais novo que não subiu.
        else if (compartilhada.current && emAndamento.current === 0) setAviso("Revisão salva.");
      });
  }

  return { marcas, aviso, marcar };
}

function textoDaRevisao(marcas: Record<string, Marca>): string {
  return SECOES.map(([id, titulo]) => {
    const { v, nota, escolha } = marcas[id] ?? MARCA_VAZIA;
    const situacao = v === "ok" ? "aprovo" : v === "adj" ? "AJUSTAR" : "(sem revisão)";
    const escolhido = escolha.length > 0 ? ` [${escolha.join(", ")}]` : "";
    return `${titulo}: ${situacao}${escolhido}${nota ? ` - ${nota}` : ""}`;
  }).join("\n");
}

function CopiarRevisao({ texto }: { texto: string }) {
  const [resultado, setResultado] = useState<"" | "copiado" | "recusado">("");
  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setResultado("copiado");
    } catch {
      setResultado("recusado");
    }
  }
  return (
    <div className="vt-copiar">
      <Tecla cor="laranja" onClick={copiar}>
        Copiar revisão
      </Tecla>
      <span role="status">
        {resultado === "copiado" && "Revisão copiada."}
        {resultado === "recusado" && "Não deu para copiar. Selecione o texto abaixo."}
      </span>
      {resultado === "recusado" && (
        <textarea
          className="vt-texto-revisao"
          aria-label="Texto da revisão"
          readOnly
          rows={SECOES.length + 1}
          value={texto}
          onFocus={(evento) => evento.target.select()}
        />
      )}
    </div>
  );
}

function Creditos() {
  return (
    <ul className="vt-creditos">
      {ESTILOS_AVATAR.map((estilo) => {
        const { obra, autor, licenca, urlObra, urlLicenca } = CREDITOS[estilo];
        return (
          <li key={estilo}>
            {NOME_ESTILO[estilo]}: adaptado de{" "}
            <a href={urlObra} target="_blank" rel="noreferrer noopener">
              {obra}
            </a>
            , de {autor}, licença{" "}
            <a href={urlLicenca} target="_blank" rel="noreferrer noopener">
              {licenca}
            </a>
            .
          </li>
        );
      })}
    </ul>
  );
}

export function Vitrine() {
  const [tema, mudarTema] = useTema();
  const [bege, mudarBege] = useBege();
  const [visao, setVisao] = useState<Visao>("normal");
  const { marcas, aviso, marcar } = useRevisao();
  const revisados = SECOES.filter(([id]) => marcas[id]?.v).length;

  return (
    <>
      <svg className="vt-filtros" width="0" height="0" aria-hidden="true">
        {Object.entries(MATRIZES).map(([nome, valores]) => (
          <filter key={nome} id={`visao-${nome}`} colorInterpolationFilters="linearRGB">
            <feColorMatrix type="matrix" values={valores} />
          </filter>
        ))}
      </svg>
      {/* Faz o Tailwind gerar a classe que o teste da variante dark: usa como sonda. */}
      <i hidden className="dark:bg-input" />

      {/* Fora do conteúdo filtrado: filtro num ancestral quebraria a posição fixa. */}
      <header className="vt-barra">
        <div className="vt-barra-linha">
          <select
            aria-label="Tema"
            value={tema}
            onChange={(evento) => mudarTema(evento.target.value as Tema)}
          >
            <option value="sistema">Tema: sistema</option>
            <option value="light">Tema: claro</option>
            <option value="dark">Tema: escuro</option>
          </select>
          <select
            aria-label="Bege"
            value={bege}
            onChange={(evento) => mudarBege(evento.target.value as Bege)}
          >
            <option value="claro">Bege: claro</option>
            <option value="amarelado">Bege: amarelado</option>
          </select>
          <select
            aria-label="Visão"
            value={visao}
            onChange={(evento) => setVisao(evento.target.value as Visao)}
          >
            <option value="normal">Visão: normal</option>
            <option value="deuteranopia">Visão: deuteranopia</option>
            <option value="protanopia">Visão: protanopia</option>
          </select>
          <p className="vt-situacao">
            <strong>{`${revisados} de ${SECOES.length} revisados`}</strong>{" "}
            <span role="status">{aviso}</span>
          </p>
        </div>
      </header>

      <main
        className="vt-conteudo"
        style={visao === "normal" ? undefined : { filter: `url(#visao-${visao})` }}
      >
        <h1>Botão da Vez · Peças (v2)</h1>
        <p className="vt-descricao">
          Estas são as peças de verdade do jogo. Teste cada uma e toque em Aprovo ou Ajustar. Se
          quiser mudar algo, escreva no comentário.
        </p>

        {SECOES.map(([id]) => {
          const Conteudo = CONTEUDO[id];
          return (
            <Secao
              key={id}
              id={id}
              marca={marcas[id] ?? MARCA_VAZIA}
              onMarca={(mudanca) => marcar(id, mudanca)}
            >
              <Conteudo
                escolha={(marcas[id] ?? MARCA_VAZIA).escolha}
                onEscolher={(escolha) => marcar(id, { escolha })}
              />
            </Secao>
          );
        })}

        <section className="vt-bloco" aria-labelledby="fim-titulo">
          <h2 id="fim-titulo">Terminou?</h2>
          <p className="vt-descricao">Copie a revisão e cole na conversa, ou avise que terminou.</p>
          <CopiarRevisao texto={textoDaRevisao(marcas)} />
          <h3>Créditos dos avatares</h3>
          <Creditos />
        </section>
      </main>
    </>
  );
}

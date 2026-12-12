import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { Avatar } from "@/componentes/avatar/Avatar";
import {
  CREDITOS,
  type DadosAvatar,
  ESTILOS_AVATAR,
  NOME_ESTILO,
} from "@/componentes/avatar/estilos";
import { GaleriaAvatar } from "@/componentes/avatar/GaleriaAvatar";
import { BotaoRodada, type EstadoBotao } from "@/componentes/BotaoRodada";
import { Chave } from "@/componentes/Chave";
import { DisplayCodigo, DisplayNumero } from "@/componentes/Display";
import { type EstadoLed, Led, TEXTO_LED } from "@/componentes/Led";
import { Modulo } from "@/componentes/Modulo";
import { Tecla } from "@/componentes/Tecla";
import { TeclaJogador } from "@/componentes/TeclaJogador";
import { abrirRevisao, type Marca } from "./revisao";
import { useRodadaDemo } from "./useRodadaDemo";
import "./Vitrine.css";

const MARCA_VAZIA: Marca = { v: "", nota: "", escolha: [] };

const BLOCOS = [
  ["fonte", "Letra dos textos", "A mesma frase em três letras. Escolha a que fica no jogo."],
  ["cores", "Tons claro e escuro", "O alumínio aparece no tema claro; o grafite, no escuro."],
  ["botao", "Botão da rodada", "Jogue uma rodada e depois confira os oito estados."],
  ["teclas", "Teclas", "A laranja é sempre a ação principal da tela. Aperte para sentir."],
  ["leds", "Luzes de presença", "Cada situação tem cor e desenho próprios."],
  ["displays", "Displays", "Tempo, pontos e código do jogo."],
  ["modulo", "Placa", "A base que agrupa as peças, com e sem uma tecla no topo."],
  ["chave", "Chave liga e desliga", "Toque em qualquer ponto da linha para mudar."],
  ["jogador", "Tecla de jogador", "Toque para escalar ou tirar alguém da rodada."],
  ["avatares", "Avatares", "Marque os estilos que ficam no jogo. Pode ser mais de um."],
  ["rack", "Tudo junto no celular", "Como as peças ficam montadas na tela de quem joga."],
] as const;
type IdBloco = (typeof BLOCOS)[number][0];

const FONTES = [
  ["Geist", '"Geist Variable"'],
  ["Barlow Semi Condensed", '"Barlow Semi Condensed"'],
  ["Chakra Petch", '"Chakra Petch"'],
] as const;

const ESTADOS: [EstadoBotao, string][] = [
  ["espera", "Antes da rodada"],
  ["amarelo", "Ainda não pode apertar"],
  ["verde", "Pode apertar"],
  ["apertou", "Apertou, esperando os outros"],
  ["queimou", "Apertou antes da hora"],
  ["venceu", "Foi o mais rápido"],
  ["perdeu", "Outro foi mais rápido"],
  ["naoApertou", "O tempo acabou"],
];

const JOGADORES: { nome: string; avatar: DadosAvatar; presenca: EstadoLed }[] = [
  { nome: "Ana", avatar: { estilo: "bottts", semente: "ana" }, presenca: "online" },
  {
    nome: "Vó Maria 👵🏽🎉",
    avatar: { estilo: "avataaars", semente: "vo-maria" },
    presenca: "segundoPlano",
  },
  {
    nome: "WWWWWWWWWWWWWWWWWWWW",
    avatar: { estilo: "fun-emoji", semente: "largo" },
    presenca: "reconectando",
  },
  { nome: "Tio Beto", avatar: { estilo: "micah", semente: "beto" }, presenca: "offline" },
  { nome: "Duda", avatar: { estilo: "adventurer", semente: "duda" }, presenca: "online" },
  { nome: "Léo", avatar: { estilo: "lorelei", semente: "leo" }, presenca: "online" },
];
const RIVAIS = ["Tio Beto", "Duda", "Léo"];

const SEMENTES = ["sol", "lua", "mar", "rio"];

type Tema = "sistema" | "light" | "dark";
type Visao = "normal" | "deuteranopia" | "protanopia";

/** Machado 2009, intensidade 1,0: uma linha por cor (R, G, B) e a do alfa. */
const MATRIZES: Record<Exclude<Visao, "normal">, string> = {
  deuteranopia:
    "0.367322 0.860646 -0.227968 0 0  0.280085 0.672501 0.047413 0 0  -0.011820 0.042940 0.968881 0 0  0 0 0 1 0",
  protanopia:
    "0.152286 1.052583 -0.204868 0 0  0.114503 0.786281 0.099216 0 0  -0.003882 -0.048116 1.051998 0 0  0 0 0 1 0",
};

function emSegundos(tempoMs: number | null): string {
  return tempoMs === null ? "" : (tempoMs / 1000).toFixed(3).replace(".", ",");
}

function alternar(lista: string[], item: string): string[] {
  return lista.includes(item) ? lista.filter((outro) => outro !== item) : [...lista, item];
}

/** Tecla de marcar: a marcada fica afundada, colorida e com um visto. */
function TeclaMarcar({
  marcada,
  cor = "verde",
  rotulo,
  children,
  onMarcar,
}: {
  marcada: boolean;
  cor?: "verde" | "amarelo";
  rotulo?: string;
  children: ReactNode;
  onMarcar: () => void;
}) {
  return (
    <Tecla
      className={`vt-marcar${marcada ? ` vt-marcada vt-marcada-${cor}` : ""}`}
      aria-pressed={marcada}
      aria-label={rotulo}
      onClick={onMarcar}
    >
      {marcada ? (
        <svg className="vt-visto" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      ) : (
        <span className="vt-soquete" aria-hidden="true" />
      )}
      {children}
    </Tecla>
  );
}

function Bloco({
  id,
  marca,
  onMarca,
  children,
}: {
  id: IdBloco;
  marca: Marca;
  onMarca: (mudanca: Partial<Marca>) => void;
  children: ReactNode;
}) {
  const [, titulo, descricao] = BLOCOS.find(([bloco]) => bloco === id) ?? ["", id, ""];
  return (
    <section id={id} className="vt-bloco" aria-labelledby={`${id}-titulo`}>
      <h2 id={`${id}-titulo`}>{titulo}</h2>
      <p className="vt-descricao">{descricao}</p>
      <div className="vt-palco">{children}</div>
      {/* biome-ignore lint/a11y/useSemanticElements: fieldset traz borda e largura mínima próprias */}
      <div className="vt-revisao" role="group" aria-label={`Revisão: ${titulo}`}>
        <TeclaMarcar marcada={marca.v === "ok"} onMarcar={() => onMarca({ v: "ok" })}>
          Aprovo
        </TeclaMarcar>
        <TeclaMarcar
          marcada={marca.v === "adj"}
          cor="amarelo"
          onMarcar={() => onMarca({ v: "adj" })}
        >
          Ajustar
        </TeclaMarcar>
        <label className="vt-comentario">
          <span>Comentário</span>
          <textarea
            rows={1}
            value={marca.nota}
            onChange={(evento) => onMarca({ nota: evento.target.value })}
          />
        </label>
      </div>
    </section>
  );
}

function BotaoJogavel() {
  const { estado, tempoMs, jogar, apertar } = useRodadaDemo();
  return (
    <div className="vt-jogavel" data-testid="jogavel">
      <BotaoRodada estado={estado} onApertar={apertar} />
      <div className="vt-jogavel-painel">
        <DisplayNumero valor={emSegundos(tempoMs)} casas={4} rotulo="Segundos" />
        <Tecla variante="principal" onClick={jogar}>
          Jogar
        </Tecla>
        <p>Toque em Jogar, espere o botão ficar verde e aperte o mais rápido que puder.</p>
      </div>
    </div>
  );
}

function CelularMontado() {
  const { estado, tempoMs, jogar, apertar } = useRodadaDemo();
  const correndo = estado === "amarelo" || estado === "verde";
  const ledRival: EstadoLed = estado === "espera" ? "online" : correndo ? "aguardando" : "apertou";
  return (
    <div className="vt-celular">
      <Modulo titulo="Tempo">
        <DisplayNumero valor={emSegundos(tempoMs)} casas={4} rotulo="Segundos" />
      </Modulo>
      <Modulo titulo="Rodada">
        <div className="vt-principal">
          <BotaoRodada estado={estado} onApertar={apertar} />
          <Tecla variante="principal" onClick={jogar}>
            Jogar
          </Tecla>
        </div>
      </Modulo>
      <Modulo titulo="Rivais">
        <ul className="vt-rivais">
          {RIVAIS.map((nome) => (
            <li key={nome}>
              <Led estado={ledRival} />
              {nome}
            </li>
          ))}
        </ul>
      </Modulo>
      <Modulo titulo="Você">
        <div className="vt-voce">
          <Avatar dados={{ estilo: "bottts", semente: "ana" }} tamanho={40} />
          <strong>Ana</strong>
          <Led estado="online" />
        </div>
      </Modulo>
    </div>
  );
}

function Chaves() {
  const [som, setSom] = useState(true);
  const [vibrar, setVibrar] = useState(false);
  return (
    <Modulo titulo="Ajustes">
      <Chave rotulo="Som" ligada={som} onMudar={setSom} />
      <Chave rotulo="Vibrar" ligada={vibrar} onMudar={setVibrar} />
      <Chave rotulo="Telão (bloqueada)" ligada onMudar={() => {}} desabilitada />
      <Chave rotulo="Narração (bloqueada)" ligada={false} onMudar={() => {}} desabilitada />
    </Modulo>
  );
}

function Jogadores() {
  const [escalados, setEscalados] = useState<string[]>(["Ana"]);
  return (
    <Modulo titulo="Jogadores">
      <div className="vt-jogadores">
        {JOGADORES.map(({ nome, avatar, presenca }) => (
          <TeclaJogador
            key={nome}
            nome={nome}
            avatar={avatar}
            presenca={presenca}
            escalado={escalados.includes(nome)}
            onAlternar={() => setEscalados((atuais) => alternar(atuais, nome))}
          />
        ))}
      </div>
    </Modulo>
  );
}

function EscolhaDoJogador() {
  const [avatar, setAvatar] = useState<DadosAvatar>({ estilo: "bottts", semente: "sol" });
  const sorteados = useRef(0);
  return (
    <Modulo titulo="Como o jogador escolhe">
      <GaleriaAvatar
        valor={avatar}
        onMudar={setAvatar}
        sortear={() => {
          sorteados.current += 1;
          return `sorteio-${sorteados.current}`;
        }}
      />
    </Modulo>
  );
}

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

  function marcar(bloco: IdBloco, mudanca: Partial<Marca>) {
    const marca = { ...(marcas[bloco] ?? MARCA_VAZIA), ...mudanca };
    setMarcas((atuais) => ({ ...atuais, [bloco]: marca }));
    if (compartilhada.current) setAviso("Salvando…");
    emAndamento.current += 1;
    revisao.current
      ?.salvar(bloco, marca)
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
  return BLOCOS.map(([id, titulo]) => {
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
      <Tecla variante="principal" onClick={copiar}>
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
          rows={BLOCOS.length + 1}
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
  const [visao, setVisao] = useState<Visao>("normal");
  const { marcas, aviso, marcar } = useRevisao();
  const revisados = BLOCOS.filter(([id]) => marcas[id]?.v).length;
  const fonteEscolhida = marcas.fonte?.escolha ?? [];
  const estilosEscolhidos = marcas.avatares?.escolha ?? [];

  function bloco(id: IdBloco) {
    return {
      id,
      marca: marcas[id] ?? MARCA_VAZIA,
      onMarca: (mudanca: Partial<Marca>) => marcar(id, mudanca),
    };
  }

  return (
    <>
      <svg className="vt-filtros" width="0" height="0" aria-hidden="true">
        {Object.entries(MATRIZES).map(([nome, valores]) => (
          <filter key={nome} id={`visao-${nome}`} colorInterpolationFilters="linearRGB">
            <feColorMatrix type="matrix" values={valores} />
          </filter>
        ))}
      </svg>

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
            aria-label="Visão"
            value={visao}
            onChange={(evento) => setVisao(evento.target.value as Visao)}
          >
            <option value="normal">Visão: normal</option>
            <option value="deuteranopia">Visão: deuteranopia</option>
            <option value="protanopia">Visão: protanopia</option>
          </select>
          <p className="vt-situacao">
            <strong>{`${revisados} de ${BLOCOS.length} revisados`}</strong>{" "}
            <span role="status">{aviso}</span>
          </p>
        </div>
      </header>

      <main
        className="vt-conteudo"
        style={visao === "normal" ? undefined : { filter: `url(#visao-${visao})` }}
      >
        <h1>Sistema visual do Botão da Vez</h1>
        <p className="vt-descricao">
          Estas são as peças de verdade do jogo. Teste cada uma e toque em Aprovo ou Ajustar. Se
          quiser mudar algo, escreva no comentário.
        </p>

        <Bloco {...bloco("fonte")}>
          <div className="vt-trio">
            {FONTES.map(([nome, familia]) => (
              <div
                key={nome}
                style={{ "--fonte-rotulo": `${familia}, sans-serif` } as CSSProperties}
              >
                <Modulo titulo="Jogadores">
                  <p className="vt-frase">VOCÊ FOI ESCALADO!</p>
                  <span className="tecla vt-amostra">AÇÃO</span>
                  <p className="vt-nome-fonte">{nome}</p>
                  <TeclaMarcar
                    marcada={fonteEscolhida.includes(nome)}
                    rotulo={`Escolher ${nome}`}
                    onMarcar={() => marcar("fonte", { escolha: [nome] })}
                  >
                    Escolher
                  </TeclaMarcar>
                </Modulo>
              </div>
            ))}
          </div>
        </Bloco>

        <Bloco {...bloco("cores")}>
          <div className="vt-par">
            {(["light", "dark"] as const).map((esquema) => (
              <div
                key={esquema}
                className="vt-tom"
                data-tom={esquema}
                style={{ colorScheme: esquema }}
              >
                <Modulo titulo={esquema === "light" ? "Alumínio" : "Grafite"}>
                  <p>Texto comum sobre a placa.</p>
                  <div className="vt-fila">
                    <Tecla>Normal</Tecla>
                    <Tecla variante="principal">Principal</Tecla>
                  </div>
                  <div className="vt-fila">
                    <Led estado="online" mostrarTexto />
                    <Led estado="reconectando" mostrarTexto />
                  </div>
                </Modulo>
              </div>
            ))}
          </div>
        </Bloco>

        <Bloco {...bloco("botao")}>
          <BotaoJogavel />
          <ul className="vt-estados">
            {ESTADOS.map(([estado, legenda]) => (
              <li key={estado} data-estado={estado}>
                <BotaoRodada estado={estado} />
                <p>{legenda}</p>
              </li>
            ))}
          </ul>
        </Bloco>

        <Bloco {...bloco("teclas")}>
          <Modulo titulo="Controles">
            <div className="vt-fila">
              <Tecla variante="principal">Iniciar rodada</Tecla>
              <Tecla>Cancelar</Tecla>
              <Tecla variante="principal" disabled>
                Principal bloqueada
              </Tecla>
              <Tecla disabled>Bloqueada</Tecla>
            </div>
          </Modulo>
        </Bloco>

        <Bloco {...bloco("leds")}>
          <Modulo titulo="Presença">
            <ul className="vt-leds">
              {(Object.keys(TEXTO_LED) as EstadoLed[]).map((estado) => (
                <li key={estado} data-led={estado}>
                  <Led estado={estado} mostrarTexto />
                </li>
              ))}
            </ul>
          </Modulo>
        </Bloco>

        <Bloco {...bloco("displays")}>
          <div className="vt-fila">
            <DisplayNumero valor="0,312" casas={4} rotulo="Segundos" />
            <DisplayNumero valor="7" casas={2} rotulo="Pontos" />
            <DisplayNumero valor="" casas={4} rotulo="Sem tempo" />
            <DisplayCodigo codigo="K7M4Q" />
          </div>
        </Bloco>

        <Bloco {...bloco("modulo")}>
          <div className="vt-par">
            <Modulo titulo="Rodada">
              <p>Placa simples, com quatro parafusos.</p>
            </Modulo>
            <Modulo titulo="Placar" acao={<Tecla>Zerar</Tecla>}>
              <p>Placa com uma tecla no topo.</p>
            </Modulo>
          </div>
        </Bloco>

        <Bloco {...bloco("chave")}>
          <Chaves />
        </Bloco>

        <Bloco {...bloco("jogador")}>
          <Jogadores />
        </Bloco>

        <Bloco {...bloco("avatares")}>
          <ul className="vt-avatares">
            {ESTILOS_AVATAR.map((estilo) => (
              <li key={estilo}>
                <h3>{NOME_ESTILO[estilo]}</h3>
                <div className="vt-rostos">
                  {SEMENTES.map((semente) => (
                    <Avatar key={semente} dados={{ estilo, semente }} tamanho={56} />
                  ))}
                </div>
                <TeclaMarcar
                  marcada={estilosEscolhidos.includes(estilo)}
                  rotulo={`Fica no jogo: ${NOME_ESTILO[estilo]}`}
                  onMarcar={() =>
                    marcar("avatares", { escolha: alternar(estilosEscolhidos, estilo) })
                  }
                >
                  Fica no jogo
                </TeclaMarcar>
              </li>
            ))}
          </ul>
          <EscolhaDoJogador />
        </Bloco>

        <Bloco {...bloco("rack")}>
          <CelularMontado />
        </Bloco>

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

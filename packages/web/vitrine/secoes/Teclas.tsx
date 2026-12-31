import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { Bloco } from "@/componentes/Bloco";
import { Icone, type NomeIcone } from "@/componentes/Icone";
import { type AlturaTecla, type CorTecla, Tecla } from "@/componentes/Tecla";
import { TeclaIcone } from "@/componentes/TeclaIcone";
import { TextoFixo } from "@/componentes/TextoFixo";

const ALTURAS: readonly AlturaTecla[] = ["p", "m", "g"];
const CORES: readonly { cor: CorTecla; nome: string; uso: string; texto: string }[] = [
  { cor: "laranja", nome: "Laranja", uso: "Ação principal", texto: "JOGAR" },
  { cor: "preta", nome: "Preta", uso: "Ação comum", texto: "CRIAR" },
  { cor: "cinzaEscura", nome: "Cinza escura", uso: "Apoio", texto: "EDITAR" },
  { cor: "cinzaClara", nome: "Cinza clara", uso: "Opções", texto: "AJUSTES" },
  { cor: "branca", nome: "Branca", uso: "Ação discreta", texto: "SAIR" },
];

const CORPOS = [
  { corpo: "bege", nome: "Bege" },
  { corpo: "chumbo", nome: "Chumbo" },
] as const;
/** Fora de um bloco, quem usa diz que a superfície é o fundo. */
const NO_FUNDO = { "--superficie": "var(--fundo)", margin: "0.75rem 0 1.25rem" } as CSSProperties;

function TeclasSuperficie() {
  return (
    <div className="vt-fileira">
      {ALTURAS.map((altura) => (
        <Tecla key={altura} cor="superficie" altura={altura}>
          SOBRE
        </Tecla>
      ))}
    </div>
  );
}

const TECLAS_ICONE: readonly { altura: AlturaTecla; icone: NomeIcone; rotulo: string }[] = [
  { altura: "p", icone: "copiar", rotulo: "Copiar código" },
  { altura: "m", icone: "voltar", rotulo: "Voltar" },
  { altura: "g", icone: "mais", rotulo: "Aumentar" },
];

const NOMES_ICONE: Record<NomeIcone, string> = {
  som: "Som",
  mudo: "Mudo",
  copiar: "Copiar",
  voltar: "Voltar",
  remover: "Tirar do jogo",
  certo: "Certo",
  fechar: "Fechar",
  alerta: "Alerta",
  info: "Informação",
  mais: "Mais",
  menos: "Menos",
  ver: "Ver",
  esconder: "Esconder",
  sortear: "Sortear",
  relogio: "Relógio",
  estrela: "Estrela",
  chama: "Chama",
  celular: "Celular",
  comSinal: "Com sinal",
  semSinal: "Sem sinal",
  girar: "Girar",
  sino: "Sino",
  trofeu: "Troféu",
  igual: "Igual",
  ninguem: "Ninguém",
  parar: "Parar",
  compartilhar: "Compartilhar",
};

const CARREGANDO_MS = 3000;

function Estado({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <div className="vt-estado">
      <p className="vt-suave">{nome}</p>
      <div>{children}</div>
    </div>
  );
}

function Carregar() {
  const [carregando, setCarregando] = useState(false);
  useEffect(() => {
    if (!carregando) return;
    const fim = setTimeout(() => setCarregando(false), CARREGANDO_MS);
    return () => clearTimeout(fim);
  }, [carregando]);
  return (
    <Tecla cor="laranja" carregando={carregando} onClick={() => setCarregando(true)}>
      ENTRAR
    </Tecla>
  );
}

function Alternar() {
  const [som, setSom] = useState(true);
  return (
    <Tecla pressionada={som} aria-pressed={som} onClick={() => setSom(!som)}>
      <Icone nome="som" />
      SOM
    </Tecla>
  );
}

function Trocar() {
  const [escalado, setEscalado] = useState(false);
  return (
    <Tecla cor="cinzaClara" pressionada={escalado} onClick={() => setEscalado(!escalado)}>
      <TextoFixo opcoes={["ESCALAR", "REMOVER"]} atual={escalado ? "REMOVER" : "ESCALAR"} />
    </Tecla>
  );
}

export function Teclas() {
  return (
    <>
      <Bloco titulo="Cores e alturas">
        <div className="vt-cores" data-amostra="cores">
          {CORES.map(({ cor, nome, uso, texto }) => (
            <div key={cor} className="vt-cor">
              <div>
                <p className="vt-nome">{nome}</p>
                <p className="vt-suave">{uso}</p>
              </div>
              {ALTURAS.map((altura) => (
                <Tecla key={altura} cor={cor} altura={altura}>
                  {texto}
                </Tecla>
              ))}
            </div>
          ))}
        </div>
      </Bloco>

      <Bloco titulo="Tecla de superfície">
        <div className="vt-corpos" data-amostra="superficie">
          {CORPOS.map(({ corpo, nome }) => (
            <div key={corpo} className="vt-corpo" data-corpo={corpo}>
              <p className="vt-suave">{nome}: sobre o fundo</p>
              <div style={NO_FUNDO}>
                <TeclasSuperficie />
              </div>
              <Bloco titulo="Sobre o corpo">
                <TeclasSuperficie />
              </Bloco>
            </div>
          ))}
        </div>
      </Bloco>

      <Bloco titulo="Estados">
        <div className="vt-estados">
          <Estado nome="Pressionada: aperte para soltar">
            <Alternar />
          </Estado>
          <Estado nome="Carregando: aperte para ver">
            <Carregar />
          </Estado>
          <Estado nome="O texto muda, o tamanho não">
            <Trocar />
          </Estado>
          <Estado nome="Desabilitada">
            <Tecla disabled>EDITAR</Tecla>
          </Estado>
          <Estado nome="Pressionada e desabilitada">
            <Tecla pressionada aria-pressed disabled>
              MÚSICA
            </Tecla>
          </Estado>
          <Estado nome="Travada, com o motivo">
            <Tecla cor="laranja" motivo="Escale pelo menos 2 jogadores.">
              JOGAR AGORA
            </Tecla>
          </Estado>
        </div>
      </Bloco>

      <Bloco titulo="Teclas de ícone">
        <div className="vt-fileira" data-amostra="icones">
          {TECLAS_ICONE.map(({ altura, icone, rotulo }) => (
            <TeclaIcone
              key={altura}
              altura={altura}
              cor={altura === "g" ? "branca" : "preta"}
              icone={icone}
              rotulo={rotulo}
            />
          ))}
        </div>
        <ul className="vt-icones" aria-label="Todos os ícones">
          {(Object.keys(NOMES_ICONE) as NomeIcone[]).map((nome) => (
            <li key={nome}>
              <Icone nome={nome} tamanho={24} />
              {NOMES_ICONE[nome]}
            </li>
          ))}
        </ul>
      </Bloco>
    </>
  );
}

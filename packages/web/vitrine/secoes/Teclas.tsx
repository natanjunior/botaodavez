import { type ReactNode, useEffect, useState } from "react";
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

const CORPOS = [
  { corpo: "bege", nome: "Bege" },
  { corpo: "chumbo", nome: "Chumbo" },
] as const;

/** Uma tecla só, com o nome acessível fixo: o leitor diz "ESCALAR Ana, pressionado". */
function Escalar({ nome, comeca }: { nome: string; comeca: boolean }) {
  const [escalado, setEscalado] = useState(comeca);
  return (
    <Tecla
      cor="cinzaClara"
      pressionada={escalado}
      aria-pressed={escalado}
      aria-label={`ESCALAR ${nome}`}
      onClick={() => setEscalado(!escalado)}
    >
      <span aria-hidden="true">{escalado ? "✓ ESCALADO" : "ESCALAR"}</span>
    </Tecla>
  );
}

function NosDoisCorpos() {
  return (
    <div className="vt-corpos">
      {CORPOS.map(({ corpo, nome }) => (
        <div key={corpo} className="vt-corpo" data-corpo={corpo}>
          <p className="vt-nome">{nome}</p>
          <div className="vt-estados">
            <Estado nome="Travada, laranja">
              <Tecla cor="laranja" motivo="Falta 1 jogador.">
                COMEÇAR
              </Tecla>
            </Estado>
            <Estado nome="Travada, preta">
              <Tecla motivo="Dá para sair depois desta rodada">SAIR DO JOGO</Tecla>
            </Estado>
            <Estado nome="Travada, cinza clara">
              <Tecla cor="cinzaClara" motivo="Dá para trocar depois desta rodada">
                TROCAR NOME
              </Tecla>
            </Estado>
            <Estado nome="Perigo: contorno e texto em vermelho de erro">
              <Tecla cor="perigo">ENCERRAR JOGO</Tecla>
            </Estado>
            <Estado nome="Alternância solta">
              <Escalar nome="Ana" comeca={false} />
            </Estado>
            <Estado nome="Alternância afundada">
              <Escalar nome="Pedro" comeca />
            </Estado>
            <Estado nome="Cinza clara, ao lado da laranja">
              <div className="vt-fileira">
                <Tecla cor="cinzaClara" altura="p">
                  RENOMEAR
                </Tecla>
                <Tecla cor="laranja" altura="p">
                  ABRIR TELÃO
                </Tecla>
              </div>
            </Estado>
          </div>
        </div>
      ))}
    </div>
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

      <Bloco titulo="Travada, perigo e alternância">
        <NosDoisCorpos />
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

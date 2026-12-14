import { Bloco } from "@/componentes/Bloco";
import { BotaoRodada, type EstadoBotao, type VariacaoBotao } from "@/componentes/BotaoRodada";
import { DisplayNumero } from "@/componentes/Display";
import { Tecla } from "@/componentes/Tecla";
import { type PropsConteudo, TeclaMarcar } from "../Secao";
import { useRodadaDemo } from "../useRodadaDemo";

const VARIACOES: readonly { letra: VariacaoBotao; descricao: string }[] = [
  { letra: "A", descricao: "Quadrado, com moldura preta. A tampa inteira acende por dentro." },
  { letra: "B", descricao: "Redondo, com moldura preta. A tampa inteira acende por dentro." },
  {
    letra: "C",
    descricao: "Redondo, com o plástico subindo em volta. A tampa é fosca e o anel acende.",
  },
  {
    letra: "D",
    descricao: "Redondo e alto, com o plástico subindo em volta. A tampa translúcida acende.",
  },
];

const ESTADOS: readonly { estado: EstadoBotao; legenda: string }[] = [
  { estado: "espera", legenda: "Antes da rodada" },
  { estado: "amarelo", legenda: "Ainda não pode apertar" },
  { estado: "verde", legenda: "Pode apertar" },
  { estado: "apertou", legenda: "Apertou, esperando os outros" },
  { estado: "queimou", legenda: "Apertou antes da hora" },
  { estado: "venceu", legenda: "Foi o mais rápido" },
  { estado: "perdeu", legenda: "Outra pessoa ganhou" },
  { estado: "naoApertou", legenda: "Não apertou a tempo" },
];

const emSegundos = (ms: number | null) =>
  ms === null ? "" : (ms / 1000).toFixed(3).replace(".", ",");

function Jogavel({ variacao }: { variacao: VariacaoBotao }) {
  const { estado, tempoMs, jogar, apertar } = useRodadaDemo();
  return (
    <div className="vt-jogavel" data-jogavel>
      <BotaoRodada variacao={variacao} estado={estado} onApertar={apertar} />
      <div className="vt-fileira">
        <DisplayNumero valor={emSegundos(tempoMs)} casas={4} rotulo="Segundos" />
        <Tecla cor="laranja" onClick={jogar}>
          JOGAR
        </Tecla>
      </div>
    </div>
  );
}

export function Botao({ escolha, onEscolher }: PropsConteudo) {
  return (
    <div className="vt-botoes">
      {VARIACOES.map(({ letra, descricao }) => (
        <div key={letra} data-amostra={letra}>
          <Bloco
            titulo={`Botão ${letra}`}
            topo={
              <TeclaMarcar marcada={escolha.includes(letra)} onMarcar={() => onEscolher([letra])}>
                Escolher {letra}
              </TeclaMarcar>
            }
          >
            <p className="vt-suave">{descricao}</p>
            <Jogavel variacao={letra} />
            <h3>Os oito estados</h3>
            <ul className="vt-oito">
              {ESTADOS.map(({ estado, legenda }) => (
                <li key={estado} data-estado={estado}>
                  <BotaoRodada variacao={letra} estado={estado} />
                  <p>{legenda}</p>
                </li>
              ))}
            </ul>
          </Bloco>
        </div>
      ))}
    </div>
  );
}

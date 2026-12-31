import { useSyncExternalStore } from "react";
import { Bloco } from "@/componentes/Bloco";
import { BotaoRodada, type EstadoBotao } from "@/componentes/BotaoRodada";
import { DisplayNumero } from "@/componentes/Display";
import { Tecla } from "@/componentes/Tecla";
import { useRodadaDemo } from "../useRodadaDemo";

const ESTADOS: readonly { estado: EstadoBotao; legenda: string }[] = [
  { estado: "espera", legenda: "Antes da rodada" },
  { estado: "amarelo", legenda: "Ainda não pode apertar" },
  { estado: "verde", legenda: "Pode apertar" },
  { estado: "apertou", legenda: "Apertou, esperando os outros" },
  { estado: "queimou", legenda: "Apertou antes da hora" },
  { estado: "venceu", legenda: "Foi o mais rápido: no azul da vitória" },
  { estado: "perdeu", legenda: "Outra pessoa ganhou" },
  { estado: "naoApertou", legenda: "Não apertou a tempo" },
];

const emSegundos = (ms: number | null) =>
  ms === null ? "" : (ms / 1000).toFixed(3).replace(".", ",");

/** A mesma medida do Vitrine.css, em que os oito estados passam a correr de lado. */
const CORRE_DE_LADO = "(max-width: 39.99rem)";
// O jsdom não tem matchMedia.
const ouvirLargura = (avisar: () => void) => {
  const consulta = window.matchMedia?.(CORRE_DE_LADO);
  consulta?.addEventListener("change", avisar);
  return () => consulta?.removeEventListener("change", avisar);
};
const correDeLado = () => window.matchMedia?.(CORRE_DE_LADO).matches ?? false;

/** Os botões parados ficam fora do Tab; quando a fileira corre, é ela que recebe o foco e as setas. */
function OitoEstados() {
  const corre = useSyncExternalStore(ouvirLargura, correDeLado);
  return (
    <ul className="vt-oito" aria-label="Os oito estados do botão" tabIndex={corre ? 0 : undefined}>
      {ESTADOS.map(({ estado, legenda }) => (
        <li key={estado} data-estado={estado}>
          <BotaoRodada estado={estado} tabIndex={-1} />
          <p>{legenda}</p>
        </li>
      ))}
    </ul>
  );
}

function Jogavel() {
  const { estado, tempoMs, jogar, apertar } = useRodadaDemo();
  return (
    <div className="vt-jogavel" data-jogavel>
      <BotaoRodada estado={estado} onApertar={apertar} />
      <div className="vt-fileira">
        <DisplayNumero valor={emSegundos(tempoMs)} casas={4} rotulo="Segundos" />
        <Tecla cor="laranja" onClick={jogar}>
          JOGAR
        </Tecla>
      </div>
    </div>
  );
}

export function Botao() {
  return (
    <Bloco titulo="Uma rodada">
      <Jogavel />
      <h3>Os oito estados</h3>
      <OitoEstados />
      <h3>Fora da minha rodada</h3>
      <BotaoRodada estado="aguarde" tabIndex={-1} />
    </Bloco>
  );
}

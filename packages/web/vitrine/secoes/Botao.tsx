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

/** Fora da minha rodada: apagados, com o texto trocado, sem toque e fora do Tab. */
const APAGADOS: readonly { estado: EstadoBotao; legenda: string }[] = [
  { estado: "aguarde", legenda: "Na sala, esperando a próxima rodada" },
  { estado: "assistindo", legenda: "Rodada dos outros" },
  { estado: "parada", legenda: "A mesa parou a rodada" },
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
function Estados({
  rotulo,
  estados,
  apagados = false,
}: {
  rotulo: string;
  estados: readonly { estado: EstadoBotao; legenda: string }[];
  /** Marca os itens com data-apagado, e não data-estado: os oito são medidos à parte no e2e. */
  apagados?: boolean;
}) {
  const corre = useSyncExternalStore(ouvirLargura, correDeLado);
  return (
    <ul className="vt-oito" aria-label={rotulo} tabIndex={corre ? 0 : undefined}>
      {estados.map(({ estado, legenda }) => (
        <li key={estado} {...{ [apagados ? "data-apagado" : "data-estado"]: estado }}>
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
      <Estados rotulo="Os oito estados do botão" estados={ESTADOS} />
      <h3>Os três apagados</h3>
      <Estados rotulo="Os três estados apagados do botão" estados={APAGADOS} apagados />
    </Bloco>
  );
}

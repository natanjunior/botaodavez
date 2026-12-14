import { DisplayNumero } from "./Display";
import { TeclaIcone } from "./TeclaIcone";
import "./AjusteNumero.css";

const decimais = (numero: number) => String(numero).split(".")[1]?.length ?? 0;

export function AjusteNumero({
  rotulo,
  valor,
  min,
  max,
  passo = 1,
  casas,
  onMudar,
  disabled,
}: {
  rotulo: string;
  valor: number;
  min: number;
  max: number;
  passo?: number | undefined;
  casas: number;
  onMudar: (valor: number) => void;
  disabled?: boolean | undefined;
}) {
  const texto = String(valor).replace(".", ",");
  // 0,1 + 0,2 daria 0,30000000000000004: arredonda pelas casas do passo (e do mínimo, de onde parte).
  const precisao = Math.max(decimais(passo), decimais(min));
  const ir = (novo: number) =>
    onMudar(Math.min(max, Math.max(min, Number(novo.toFixed(precisao)))));
  return (
    // biome-ignore lint/a11y/useSemanticElements: fieldset traz borda e largura mínima próprias
    <div className="ajuste" role="group" aria-label={rotulo}>
      <TeclaIcone
        cor="branca"
        icone="menos"
        rotulo={`Diminuir ${rotulo}`}
        disabled={disabled}
        aria-disabled={valor <= min}
        onClick={() => ir(valor - passo)}
      />
      {/* O desenho sai do leitor de tela: o valor é lido, e anunciado ao mudar, pelo texto. */}
      <div aria-hidden="true">
        <DisplayNumero rotulo={rotulo} valor={texto} casas={casas} />
      </div>
      <span className="sr-only" aria-live="polite">
        {`${rotulo}: ${texto}`}
      </span>
      <TeclaIcone
        cor="branca"
        icone="mais"
        rotulo={`Aumentar ${rotulo}`}
        disabled={disabled}
        aria-disabled={valor >= max}
        onClick={() => ir(valor + passo)}
      />
    </div>
  );
}

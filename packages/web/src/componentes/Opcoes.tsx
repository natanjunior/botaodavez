import { RadioGroup } from "radix-ui";
import { type CSSProperties, useId } from "react";
import { classesTecla, TampaTecla } from "./Tecla";
import "./Rotulo.css";
import "./Campo.css";
import "./Opcoes.css";

/** Fileira de teclas em que só uma fica pressionada. As setas trocam. */
export function Opcoes<T extends string>({
  rotulo,
  opcoes,
  valor,
  onMudar,
  disabled,
}: {
  rotulo: string;
  opcoes: readonly { valor: T; texto: string }[];
  valor: T;
  onMudar: (valor: T) => void;
  disabled?: boolean | undefined;
}) {
  const idRotulo = useId();
  return (
    <div className="campo">
      <span id={idRotulo} className="campo-rotulo rotulo-impresso">
        {rotulo}
      </span>
      <RadioGroup.Root
        className="opcoes-fileira"
        style={{ "--opcoes": opcoes.length } as CSSProperties}
        aria-labelledby={idRotulo}
        value={valor}
        disabled={disabled}
        onValueChange={(novo) => {
          const opcao = opcoes.find((o) => o.valor === novo);
          if (opcao) onMudar(opcao.valor);
        }}
      >
        {opcoes.map((opcao) => (
          <RadioGroup.Item
            key={opcao.valor}
            value={opcao.valor}
            className={classesTecla({ cor: "cinzaClara", pressionada: opcao.valor === valor })}
          >
            <TampaTecla>
              <span className="opcao-marca" aria-hidden="true" />
              {opcao.texto}
            </TampaTecla>
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
    </div>
  );
}

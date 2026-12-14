import { RadioGroup } from "radix-ui";
import { Moldura } from "../Display";
import { Icone } from "../Icone";
import { classesTecla, TampaTecla, Tecla } from "../Tecla";
import { Avatar } from "./Avatar";
import { CREDITOS, type DadosAvatar, estiloValido } from "./estilos";
import "./EscolhaAvatar.css";

/** O escolhido grande, uma grade de sugestões e "Sortear outro" para sair dela. */
export function EscolhaAvatar({
  valor,
  sementes,
  onMudar,
  sortear,
}: {
  valor: DadosAvatar;
  sementes: readonly string[];
  onMudar: (d: DadosAvatar) => void;
  sortear: () => string;
}) {
  const estilo = estiloValido(valor.estilo);
  const credito = CREDITOS[estilo];
  return (
    <div className="escolha-avatar">
      <div className="avatar-atual">
        <Moldura>
          <span className="avatar-escolhido">
            <Avatar dados={valor} tamanho={112} />
          </span>
        </Moldura>
        <Tecla onClick={() => onMudar({ estilo, semente: sortear() })}>Sortear outro</Tecla>
      </div>
      <RadioGroup.Root
        className="avatar-grade"
        aria-label="Avatar"
        value={valor.semente}
        onValueChange={(semente) => onMudar({ estilo, semente })}
      >
        {sementes.map((semente, i) => {
          const escolhido = semente === valor.semente;
          return (
            <RadioGroup.Item
              key={semente}
              value={semente}
              aria-label={`Avatar ${i + 1}`}
              className={classesTecla({
                cor: "cinzaClara",
                altura: "g",
                pressionada: escolhido,
                className: "tecla-quadrada",
              })}
            >
              <TampaTecla>
                <Avatar dados={{ estilo, semente }} tamanho={48} />
                {escolhido && (
                  <span className="avatar-visto">
                    <Icone nome="certo" tamanho={16} />
                  </span>
                )}
              </TampaTecla>
            </RadioGroup.Item>
          );
        })}
      </RadioGroup.Root>
      <p className="avatar-credito">
        Adaptado de{" "}
        <a href={credito.urlObra} target="_blank" rel="noreferrer noopener">
          {credito.obra}
        </a>
        , de {credito.autor}, licença{" "}
        <a href={credito.urlLicenca} target="_blank" rel="noreferrer noopener">
          {credito.licenca}
        </a>
        .
      </p>
    </div>
  );
}

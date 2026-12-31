import { RadioGroup } from "radix-ui";
import { useState } from "react";
import { Divisao } from "../Divisao";
import { Icone } from "../Icone";
import { classesTecla, TampaTecla, Tecla } from "../Tecla";
import { Avatar } from "./Avatar";
import { type DadosAvatar, estiloValido } from "./estilos";
import "./EscolhaAvatar.css";

/**
 * A grade 4×3 (spec R2 §5.9): 11 sugestões e SORTEAR na 12ª casa. O sorteado entra na 1ª casa, já
 * escolhido, e as outras não mudam. Um avatar de fora das sugestões (o guardado, o inicial) também
 * fica nela, para o escolhido sempre aparecer.
 */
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
  const [sugerida = "", ...outras] = sementes;
  const [primeira, setPrimeira] = useState(() =>
    sementes.includes(valor.semente) ? sugerida : valor.semente,
  );
  const [sorteios, setSorteios] = useState(0);
  // Texto igual não é anunciado de novo: o espaço no fim muda a cada sorteio.
  const anuncio = sorteios > 0 ? `Novo avatar sorteado${sorteios % 2 ? "" : "\u00a0"}` : "";
  const estilo = estiloValido(valor.estilo);
  return (
    <Divisao rotulo="AVATAR">
      <div className="avatar-grade">
        <RadioGroup.Root
          className="avatar-opcoes"
          aria-label="Avatar"
          value={valor.semente}
          onValueChange={(semente) => onMudar({ estilo, semente })}
        >
          {[primeira, ...outras].map((semente, i) => {
            const escolhido = semente === valor.semente;
            return (
              <RadioGroup.Item
                key={semente}
                value={semente}
                aria-label={`Avatar ${i + 1}`}
                className={classesTecla({ cor: "cinzaClara", pressionada: escolhido })}
              >
                <TampaTecla>
                  <Avatar dados={{ estilo, semente }} tamanho={46} />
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
        {/* é ação, não opção: fica fora do `RadioGroup` */}
        <Tecla
          aria-label="Sortear outro avatar"
          onClick={() => {
            const semente = sortear();
            setPrimeira(semente);
            onMudar({ estilo, semente });
            setSorteios(sorteios + 1);
          }}
        >
          <Icone nome="sortear" tamanho={34} />
        </Tecla>
      </div>
      <span className="sr-only" role="status">
        {anuncio}
      </span>
    </Divisao>
  );
}

import { useState } from "react";
import { Aviso } from "@/componentes/Aviso";
import { Bloco } from "@/componentes/Bloco";
import { Divisao } from "@/componentes/Divisao";
import { LuzTexto } from "@/componentes/LuzTexto";
import { Tecla } from "@/componentes/Tecla";
import { TeclaIcone } from "@/componentes/TeclaIcone";
import { TextoFixo } from "@/componentes/TextoFixo";

function LuzDeTeste() {
  const [ligada, setLigada] = useState(true);
  return (
    <div className="vt-fileira vt-meio" data-amostra="luz">
      <LuzTexto ligada={ligada} />
      <Tecla altura="p" pressionada={ligada} onClick={() => setLigada(!ligada)}>
        <TextoFixo opcoes={["LIGAR", "DESLIGAR"]} atual={ligada ? "DESLIGAR" : "LIGAR"} />
      </Tecla>
    </div>
  );
}

export function Estrutura() {
  return (
    <>
      <div className="vt-pares">
        <Bloco titulo="Bloco com luz no topo" topo={<LuzTexto ligada />}>
          <p>Uma placa de plástico para cada função. O topo aceita uma luz ou uma tecla.</p>
        </Bloco>
        <Bloco
          titulo="Bloco com tecla no topo"
          topo={<TeclaIcone icone="fechar" altura="p" rotulo="Fechar" />}
        >
          <p>O título é impresso no plástico, como nas teclas de um aparelho.</p>
        </Bloco>
      </div>

      <Bloco titulo="Divisão">
        <div className="vt-pares">
          <Divisao rotulo="SOM">
            <div className="vt-fileira">
              <Tecla altura="p" cor="cinzaClara">
                LIGAR
              </Tecla>
              <Tecla altura="p" cor="cinzaClara">
                TESTAR
              </Tecla>
            </div>
          </Divisao>
          <Divisao rotulo="TEMPO DE ESPERA">
            <p>Só uma linha desenhada, sem profundidade, para separar dentro de um bloco.</p>
          </Divisao>
        </div>
      </Bloco>

      <Bloco titulo="Aviso curto">
        <div className="vt-pilha">
          <Aviso tipo="reconectando" texto="Reconectando…" />
          <Aviso tipo="certo" texto="Código copiado" />
          <Aviso
            tipo="alerta"
            texto="Ana está offline"
            acao={<Tecla altura="p">Jogar sem a Ana</Tecla>}
          />
        </div>
      </Bloco>

      <Bloco titulo="Luz com texto">
        <div className="vt-pares">
          <div className="vt-fileira vt-meio">
            <LuzTexto ligada />
            <LuzTexto ligada={false} />
          </div>
          <LuzDeTeste />
        </div>
      </Bloco>
    </>
  );
}

import { useState } from "react";
import { AcaoEstado } from "@/componentes/AcaoEstado";
import { AjusteNumero } from "@/componentes/AjusteNumero";
import { Bloco } from "@/componentes/Bloco";
import { BotaoRodada } from "@/componentes/BotaoRodada";
import { DisplayNumero } from "@/componentes/Display";
import { DisplayLista } from "@/componentes/DisplayLista";
import { DisplayMensagem } from "@/componentes/DisplayMensagem";
import { Divisao } from "@/componentes/Divisao";
import { LinhaAcao, ListaAcoes } from "@/componentes/LinhaAcao";
import { Tecla } from "@/componentes/Tecla";
import { avatarDe, jogador, RANKING, rivais } from "../exemplos";
import { Codigo, EntrarComNome, ESCALAR, MeuAvatar } from "./Entradas";

const nada = () => {};

const JOGADORES = [
  jogador("Vó Maria", { sinal: "online" }),
  jogador("Ana", { sinal: "online" }),
  jogador("Pedro", { sinal: "segundoPlano" }),
];

/** CEN-20: com menos de 2 escalados, JOGAR fica travada. */
function Escalar() {
  const [escalados, setEscalados] = useState<readonly string[]>(["Ana"]);
  return (
    <div className="vt-pilha">
      <ListaAcoes rotulo="Jogadores para escalar" colunas={["Jogador", "Escalação"]}>
        {JOGADORES.map((item) => (
          <LinhaAcao
            key={item.id}
            item={item}
            acoes={
              <AcaoEstado
                {...ESCALAR}
                contexto={item.nome}
                ligado={escalados.includes(item.nome)}
                onMudar={(entra) =>
                  setEscalados(
                    entra
                      ? [...escalados, item.nome]
                      : escalados.filter((nome) => nome !== item.nome),
                  )
                }
              />
            }
          />
        ))}
      </ListaAcoes>
      <div>
        <Tecla
          cor="laranja"
          altura="g"
          motivo={escalados.length < 2 ? "Escale pelo menos 2 jogadores." : undefined}
        >
          JOGAR
        </Tecla>
      </div>
    </div>
  );
}

/** CEN-30: quem já apertou vê só o sinal dos outros, sem tempo. Até 4 rivais, em linhas. */
function Rodada({ quantos }: { quantos: number }) {
  return (
    <div className="vt-rodada" data-rivais>
      <BotaoRodada estado="apertou" tabIndex={-1} />
      <DisplayLista
        rotulo="Rivais"
        itens={rivais(quantos)}
        modo={quantos > 4 ? "compacto" : "linhas"}
        vazio="Ninguém escalado ainda"
      />
    </div>
  );
}

/** I-05. Parte do limite de hoje, 10 s (RN-19). */
function LimiteNoVerde() {
  const [segundos, setSegundos] = useState(10);
  return (
    <AjusteNumero
      rotulo="Segundos"
      valor={segundos}
      min={1}
      max={20}
      casas={2}
      onMudar={setSegundos}
    />
  );
}

export function Encaixes() {
  return (
    <>
      <Bloco titulo="Jogador com ação">
        <Escalar />
      </Bloco>

      <div className="vt-pares">
        <Bloco titulo="Botão com 3 rivais">
          <Rodada quantos={3} />
        </Bloco>
        <Bloco titulo="Botão com 19 rivais">
          <Rodada quantos={19} />
        </Bloco>
      </div>

      <div className="vt-pares">
        <Bloco titulo="Pedido de entrada, na mesa">
          <ListaAcoes rotulo="Pedido de entrada">
            <LinhaAcao
              item={jogador("Ana", { sinal: "aguardando" })}
              acoes={
                <>
                  <Tecla onClick={nada}>
                    ACEITAR <span className="sr-only">Ana</span>
                  </Tecla>
                  <Tecla cor="cinzaClara" onClick={nada}>
                    RECUSAR <span className="sr-only">Ana</span>
                  </Tecla>
                </>
              }
            />
          </ListaAcoes>
        </Bloco>
        <Bloco titulo="Pedido de entrada, no celular da Ana">
          <DisplayMensagem tom="aguardando" titulo="Aguardando o organizador aceitar…" />
        </Bloco>
      </div>

      <div className="vt-pares">
        <Bloco titulo="Formulário de entrar">
          <div className="vt-pilha vt-junto">
            <Codigo rotulo="Código do jogo" inicial="K7M4Q" />
            <EntrarComNome>
              <MeuAvatar />
            </EntrarComNome>
          </div>
        </Bloco>
        <Bloco titulo="Ranking">
          <div className="vt-pilha">
            <DisplayMensagem tom="aviso" titulo="FIM DE JOGO!" />
            <DisplayLista rotulo="Vitórias da noite" itens={RANKING} vazio="Ninguém venceu ainda" />
            <div>
              <DisplayNumero valor="0,312" casas={4} rotulo="Melhor tempo" />
            </div>
          </div>
        </Bloco>
      </div>

      <div className="vt-pares">
        <Bloco titulo="Configuração">
          <div className="vt-pilha">
            <p className="vt-suave">
              Ideia para o futuro, ainda fora das fases: ajustar o limite no verde.
            </p>
            <Divisao rotulo="LIMITE NO VERDE">
              <LimiteNoVerde />
            </Divisao>
          </div>
        </Bloco>
        <Bloco titulo="Medalha">
          <div className="vt-pilha">
            <p className="vt-suave">
              Ideia para o futuro, ainda fora das fases: medalha na primeira vez com menos de 0,100
              s.
            </p>
            <DisplayMensagem
              tom="vitoria"
              titulo="Rápido no gatilho"
              apoio="Ana"
              valor="0,080"
              avatar={avatarDe("Ana")}
            />
          </div>
        </Bloco>
      </div>
    </>
  );
}

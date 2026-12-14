import { useState } from "react";
import { AcaoEstado } from "@/componentes/AcaoEstado";
import { Bloco } from "@/componentes/Bloco";
import { CampoTexto } from "@/componentes/CampoTexto";
import { DisplayCodigo, DisplayNumero, type LugarRotulo } from "@/componentes/Display";
import { DisplayLista } from "@/componentes/DisplayLista";
import { LuzTexto } from "@/componentes/LuzTexto";
import { Tecla } from "@/componentes/Tecla";
import { RANKING } from "../exemplos";
import { type PropsConteudo, TeclaMarcar } from "../Secao";
import { ESCALAR } from "./Entradas";

function Escolher({ opcao, escolha, onEscolher }: PropsConteudo & { opcao: string }) {
  return (
    <TeclaMarcar marcada={escolha.includes(opcao)} onMarcar={() => onEscolher([opcao])}>
      Escolher {opcao}
    </TeclaMarcar>
  );
}

const BEGES = [
  { bege: "claro", nome: "Bege claro" },
  { bege: "amarelado", nome: "Bege amarelado" },
] as const;

/** Uma peça de cada material: teclas, vidro, luz, rebaixo e texto impresso. */
function Pecas() {
  const [escalado, setEscalado] = useState(false);
  return (
    <div className="vt-pilha">
      <div className="vt-fileira">
        <Tecla cor="laranja">JOGAR</Tecla>
        <Tecla>CRIAR</Tecla>
        <Tecla cor="cinzaEscura">EDITAR</Tecla>
        <Tecla cor="cinzaClara">AJUSTES</Tecla>
        <Tecla cor="branca">SAIR</Tecla>
      </div>
      <div className="vt-fileira">
        <DisplayNumero valor="0,312" casas={4} rotulo="Segundos" />
        <DisplayCodigo codigo="K7M4Q" />
        <LuzTexto ligada />
      </div>
      <AcaoEstado {...ESCALAR} contexto="Ana" ligado={escalado} onMudar={setEscalado} />
      <CampoTexto
        rotulo="Seu nome"
        ajuda="É o nome que todos veem no jogo."
        defaultValue="Aninha"
        autoComplete="off"
        maxLength={20}
      />
      <CampoTexto
        rotulo="Nome"
        erro="Já tem uma Ana nesse jogo, escolhe outro nome"
        defaultValue="ana"
        autoComplete="off"
        maxLength={20}
      />
    </div>
  );
}

export function Bege(props: PropsConteudo) {
  return (
    <div className="vt-pares">
      {BEGES.map(({ bege, nome }) => (
        <div key={bege} className="vt-corpo" data-corpo={bege} data-bege={bege}>
          <Bloco titulo={nome} topo={<Escolher opcao={bege} {...props} />}>
            <Pecas />
          </Bloco>
        </div>
      ))}
    </div>
  );
}

const LUGARES: readonly { lugar: LugarRotulo; nome: string }[] = [
  { lugar: "fora", nome: "Rótulo fora, no plástico" },
  { lugar: "dentro", nome: "Rótulo dentro, no vidro" },
];

export function Rotulo(props: PropsConteudo) {
  return (
    <div className="vt-pares">
      {LUGARES.map(({ lugar, nome }) => (
        <Bloco key={lugar} titulo={nome} topo={<Escolher opcao={lugar} {...props} />}>
          <div className="vt-pilha">
            <div className="vt-fileira" data-amostra={lugar}>
              <DisplayNumero valor="0,312" casas={4} rotulo="Segundos" lugarRotulo={lugar} />
              <DisplayNumero valor="3" casas={2} rotulo="Rodada" lugarRotulo={lugar} />
              <DisplayCodigo codigo="K7M4Q" lugarRotulo={lugar} />
              {/* Vazio: só os segmentos apagados. */}
              <DisplayNumero valor="" casas={4} rotulo="Segundos" lugarRotulo={lugar} />
            </div>
            <DisplayLista
              rotulo="Vitórias da noite"
              itens={RANKING}
              vazio="Ninguém venceu ainda"
              lugarRotulo={lugar}
            />
          </div>
        </Bloco>
      ))}
    </div>
  );
}

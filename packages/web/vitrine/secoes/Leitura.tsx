import { useState } from "react";
import { Bloco } from "@/componentes/Bloco";
import { DisplayLista, type ItemLista } from "@/componentes/DisplayLista";
import { DisplayMensagem } from "@/componentes/DisplayMensagem";
import { Divisao } from "@/componentes/Divisao";
import type { TipoSinal } from "@/componentes/Sinal";
import { Tecla } from "@/componentes/Tecla";
import { avatarDe, jogador, NOMES, RANKING, rivais } from "../exemplos";

const VAZIO = "Ninguém escalado ainda";

const ESCALADOS: readonly ItemLista[] = [
  jogador("Natan", { sinal: "online" }),
  jogador("Ana", { sinal: "segundoPlano" }),
  jogador("Vó Maria", { sinal: "reconectando" }),
  jogador("Pedro", { sinal: "offline", detalhe: "visto por último às 21:40", apagado: true }),
];

const TELAO: readonly ItemLista[] = [
  jogador("Ana", { posicao: "1º", destaque: true }),
  jogador("Vó Maria", { posicao: "2º" }),
  jogador("Pedro", { sinal: "queimou" }),
  jogador("João", { sinal: "naoApertou", apagado: true }),
];
const TEMPOS: Record<string, string> = { Ana: "0,312", "Vó Maria": "0,540" };
const MESA = TELAO.map((item) => {
  const valor = TEMPOS[item.nome];
  return valor ? { ...item, valor } : item;
});

const QUANTIDADES = [0, 1, 2, 20] as const;
/** O pior caso primeiro: 20 letras largas, o limite do nome. */
const DIFICEIS = ["W".repeat(20), "Vó Maria 👵🏽🎉", ...NOMES.slice(2), "Nina"];
const COM_TEMPO = 14;
/** CEN-30: só quem apertou no verde tem posição e tempo. */
const RESULTADO = DIFICEIS.map((nome, i) => {
  if (i >= COM_TEMPO) return jogador(nome, { sinal: i % 2 === 0 ? "queimou" : "naoApertou" });
  const ms = 187 + 23 * i + 2 * i * i;
  return jogador(nome, { posicao: `${i + 1}º`, valor: `0,${ms}` });
});
const PRESENCAS: readonly TipoSinal[] = ["reconectando", "online", "segundoPlano", "offline"];
const PRESENTES = DIFICEIS.map((nome, i) =>
  jogador(nome, { sinal: PRESENCAS[i % PRESENCAS.length] ?? "online" }),
);

function Prova() {
  const [quantos, setQuantos] = useState<number>(20);
  return (
    <div className="vt-pilha" data-amostra="prova">
      {/* biome-ignore lint/a11y/useSemanticElements: fieldset traz borda e largura mínima próprias */}
      <div className="vt-fileira" role="group" aria-label="Quantidade de jogadores">
        {QUANTIDADES.map((n) => (
          <Tecla
            key={n}
            altura="p"
            cor="cinzaClara"
            pressionada={quantos === n}
            aria-pressed={quantos === n}
            onClick={() => setQuantos(n)}
          >
            {n}
          </Tecla>
        ))}
      </div>
      <DisplayLista
        rotulo="Em linhas: resultado"
        itens={RESULTADO.slice(0, quantos)}
        vazio={VAZIO}
      />
      <DisplayLista
        rotulo="Compacto: presença"
        itens={PRESENTES.slice(0, quantos)}
        modo="compacto"
        vazio={VAZIO}
      />
    </div>
  );
}

export function Leitura() {
  return (
    <>
      <Bloco titulo="Jogadores escalados">
        <div className="vt-pilha">
          <DisplayLista rotulo="Escalados" itens={ESCALADOS} vazio={VAZIO} />
          <div className="vt-pares">
            <DisplayLista rotulo="Sem ninguém" itens={[]} vazio={VAZIO} />
            <DisplayLista rotulo="Abrindo o jogo" itens={[]} vazio={VAZIO} carregando />
          </div>
        </div>
      </Bloco>

      <Bloco titulo="Rivais na rodada">
        <div className="vt-pares">
          <Divisao rotulo="3 RIVAIS">
            <DisplayLista rotulo="Rivais" itens={rivais(3)} vazio={VAZIO} />
          </Divisao>
          <Divisao rotulo="19 RIVAIS">
            <DisplayLista rotulo="Rivais" itens={rivais(19)} modo="compacto" vazio={VAZIO} />
          </Divisao>
        </div>
      </Bloco>

      <Bloco titulo="Resultado">
        <div className="vt-pares">
          <Divisao rotulo="NA MESA, COM OS TEMPOS">
            <DisplayLista rotulo="Tempos em segundos" itens={MESA} vazio={VAZIO} />
          </Divisao>
          <Divisao rotulo="NO TELÃO, SEM OS TEMPOS">
            <DisplayLista rotulo="Ordem de chegada" itens={TELAO} vazio={VAZIO} />
          </Divisao>
        </div>
      </Bloco>

      <Bloco titulo="Ranking">
        <DisplayLista
          rotulo="Vitórias da noite"
          itens={RANKING}
          vazio="Ninguém venceu ainda"
          lugarRotulo="dentro"
        />
      </Bloco>

      <Bloco titulo="Mensagens">
        <div className="vt-pilha">
          <DisplayMensagem
            tom="vitoria"
            titulo="ANA VENCEU!"
            valor="0,312"
            avatar={avatarDe("Ana")}
          />
          <DisplayMensagem tom="empate" titulo="EMPATE!" apoio="Ana e Pedro" valor="0,287" />
          <div className="vt-pares vt-dupla">
            <DisplayMensagem tom="aviso" titulo="VOCÊ FOI ESCALADO!" />
            <DisplayMensagem tom="aguardando" titulo="Aguardando o organizador aceitar…" />
            <DisplayMensagem tom="semVencedor" titulo="NINGUÉM VENCEU" />
            <DisplayMensagem tom="parada" titulo="RODADA PARADA" />
          </div>
        </div>
      </Bloco>

      <Bloco titulo="De 0 a 20 jogadores">
        <Prova />
      </Bloco>
    </>
  );
}

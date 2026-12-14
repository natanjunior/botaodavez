import { useState } from "react";
import { Bloco } from "@/componentes/Bloco";
import { DisplayLista, type ItemLista } from "@/componentes/DisplayLista";
import { DisplayMensagem } from "@/componentes/DisplayMensagem";
import { Divisao } from "@/componentes/Divisao";
import type { TipoSinal } from "@/componentes/Sinal";
import { Tecla } from "@/componentes/Tecla";

const VAZIO = "Ninguém escalado ainda";

/** Quem vence aparece sorrindo: a semente "Ana" desenha um emoji chorando. */
const SEMENTES: Record<string, string> = { Ana: "Carol", Carol: "Ana" };
const avatarDe = (nome: string) => ({ estilo: "fun-emoji", semente: SEMENTES[nome] ?? nome });

function jogador(nome: string, resto: Omit<ItemLista, "id" | "nome" | "avatar"> = {}): ItemLista {
  return { id: nome, nome, avatar: avatarDe(nome), ...resto };
}

const ESCALADOS: readonly ItemLista[] = [
  jogador("Natan", { sinal: "online" }),
  jogador("Ana", { sinal: "segundoPlano" }),
  jogador("Vó Maria", { sinal: "reconectando" }),
  jogador("Pedro", { sinal: "offline", detalhe: "visto por último às 21:40", apagado: true }),
];

const NOMES = [
  "Ana",
  "Vó Maria",
  "Pedro",
  "Tia Lúcia",
  "João",
  "Bia",
  "Vô Antônio",
  "Carol",
  "Lucas",
  "Tio Beto",
  "Duda",
  "Rafa",
  "Helena",
  "Gui",
  "Sofia",
  "Miguel",
  "Laura",
  "Davi",
  "Clara",
];
const rivais = (quantos: number) =>
  NOMES.slice(0, quantos).map((nome, i) =>
    jogador(nome, { sinal: i % 3 === 0 ? "apertou" : "aguardando" }),
  );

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

const RANKING: readonly ItemLista[] = [
  jogador("Vó Maria", { posicao: "1º", valor: "12", destaque: true }),
  jogador("Ana", { posicao: "2º", valor: "9" }),
  jogador("Pedro", { posicao: "3º", valor: "4" }),
];

const SINAIS: readonly TipoSinal[] = [
  "reconectando",
  "online",
  "segundoPlano",
  "offline",
  "apertou",
  "aguardando",
  "queimou",
  "naoApertou",
];
const QUANTIDADES = [0, 1, 2, 20] as const;
/** O pior caso primeiro: 20 letras largas, o limite do nome. */
const PROVA = ["W".repeat(20), "Vó Maria 👵🏽🎉", ...NOMES.slice(2), "Nina"].map((nome, i) =>
  jogador(nome, {
    sinal: SINAIS[i % SINAIS.length] ?? "online",
    ...(i % 2 === 0 && { valor: "0,312" }),
  }),
);

function Prova() {
  const [quantos, setQuantos] = useState<number>(20);
  const itens = PROVA.slice(0, quantos);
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
      <DisplayLista rotulo="Em linhas" itens={itens} vazio={VAZIO} />
      <DisplayLista rotulo="Compacto" itens={itens} modo="compacto" vazio={VAZIO} />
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

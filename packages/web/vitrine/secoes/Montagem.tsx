import { useState } from "react";
import { AcaoEstado } from "@/componentes/AcaoEstado";
import { Bloco } from "@/componentes/Bloco";
import { Confirmacao } from "@/componentes/Confirmacao";
import type { ItemLista } from "@/componentes/DisplayLista";
import { LinhaAcao, ListaAcoes } from "@/componentes/LinhaAcao";
import { Tecla } from "@/componentes/Tecla";
import { TeclaIcone } from "@/componentes/TeclaIcone";

const nada = () => {};
const jogador = (nome: string, resto: Omit<ItemLista, "id" | "nome" | "avatar">): ItemLista => ({
  id: nome,
  nome,
  avatar: { estilo: "fun-emoji", semente: nome },
  ...resto,
});

/** Com os nomes mais difíceis: 20 letras largas, o limite, e emoji composto. */
const JOGADORES: readonly ItemLista[] = [
  jogador("Pedro", { sinal: "online" }),
  jogador("Vó Maria 👵🏽🎉", { sinal: "segundoPlano" }),
  jogador("W".repeat(20), { sinal: "reconectando" }),
  jogador("Zeca", { sinal: "offline", detalhe: "visto por último às 21:40", apagado: true }),
];

function Jogadores() {
  const [jogadores, setJogadores] = useState(JOGADORES);
  const [escalados, setEscalados] = useState<readonly string[]>(["Pedro"]);
  const [tirar, setTirar] = useState<string>();
  const escalar = (nome: string, entra: boolean) =>
    setEscalados(entra ? [...escalados, nome] : escalados.filter((outro) => outro !== nome));
  return (
    <>
      <ListaAcoes rotulo="Jogadores" colunas={["Jogador", "Escalação", "Jogo"]}>
        {jogadores.map((item) => (
          <LinhaAcao
            key={item.id}
            item={item}
            acoes={
              <>
                <AcaoEstado
                  ligado={escalados.includes(item.nome)}
                  acoes={["ESCALAR", "REMOVER"]}
                  estados={["NÃO ESCALADO", "ESCALADO"]}
                  contexto={item.nome}
                  onMudar={(entra) => escalar(item.nome, entra)}
                />
                <TeclaIcone
                  cor="cinzaClara"
                  icone="remover"
                  rotulo={`Tirar ${item.nome} do jogo`}
                  onClick={() => setTirar(item.nome)}
                />
              </>
            }
          />
        ))}
      </ListaAcoes>
      <Confirmacao
        aberta={tirar !== undefined}
        onFechar={() => setTirar(undefined)}
        titulo={`Tirar ${tirar} do jogo?`}
        consequencia={`${tirar} sai da sala, mas pode pedir para entrar de novo.`}
        textoConfirmar="TIRAR"
        onConfirmar={() => setJogadores(jogadores.filter(({ nome }) => nome !== tirar))}
      />
    </>
  );
}

const PEDIDOS = [
  jogador("Ana", { sinal: "aguardando" }),
  jogador("Tia Rosa", { sinal: "aguardando" }),
];

function Pedidos() {
  return (
    <ListaAcoes rotulo="Pedidos para entrar" colunas={["Pedido", "Resposta"]}>
      {PEDIDOS.map((item) => (
        <LinhaAcao
          key={item.id}
          item={item}
          acoes={
            <>
              <Tecla onClick={nada}>
                ACEITAR <span className="sr-only">{item.nome}</span>
              </Tecla>
              <Tecla cor="cinzaClara" onClick={nada}>
                RECUSAR <span className="sr-only">{item.nome}</span>
              </Tecla>
            </>
          }
        />
      ))}
    </ListaAcoes>
  );
}

function Pontos() {
  const [pontos, setPontos] = useState({ Ana: 7, "Vó Maria": 12 });
  const nomes = Object.keys(pontos) as (keyof typeof pontos)[];
  const somar = (nome: keyof typeof pontos, quanto: number) =>
    setPontos({ ...pontos, [nome]: Math.min(99, Math.max(0, pontos[nome] + quanto)) });
  return (
    <ListaAcoes rotulo="Pontos" colunas={["Pontos"]}>
      {nomes.map((nome) => (
        <LinhaAcao
          key={nome}
          item={{ numero: String(pontos[nome]), casas: 2, rotulo: nome, unidade: "Pontos" }}
          acoes={
            <>
              <TeclaIcone
                cor="branca"
                icone="menos"
                rotulo={`Tirar ponto: ${nome}`}
                onClick={() => somar(nome, -1)}
              />
              <TeclaIcone
                cor="branca"
                icone="mais"
                rotulo={`Dar ponto: ${nome}`}
                onClick={() => somar(nome, 1)}
              />
            </>
          }
        />
      ))}
    </ListaAcoes>
  );
}

function ApagarJogo() {
  const [aberta, setAberta] = useState(false);
  return (
    <div className="vt-fileira vt-meio">
      <p>Para apagar um jogo, é preciso digitar o nome ou o código dele.</p>
      <Tecla onClick={() => setAberta(true)}>APAGAR JOGO</Tecla>
      <Confirmacao
        aberta={aberta}
        onFechar={() => setAberta(false)}
        titulo="Apagar o Natal 2026?"
        consequencia="O jogo e as 40 rodadas saem da sua lista. Não dá para desfazer."
        textoConfirmar="APAGAR"
        onConfirmar={nada}
        digitar={{ rotulo: "Nome ou código do jogo", aceitos: ["Natal 2026", "K7M4Q"] }}
      />
    </div>
  );
}

export function Montagem() {
  return (
    <>
      <Bloco titulo="Jogadores">
        <Jogadores />
      </Bloco>
      <Bloco titulo="Pedidos para entrar">
        <Pedidos />
      </Bloco>
      <Bloco titulo="Placar">
        <Pontos />
      </Bloco>
      <Bloco titulo="Apagar o jogo">
        <ApagarJogo />
      </Bloco>
    </>
  );
}

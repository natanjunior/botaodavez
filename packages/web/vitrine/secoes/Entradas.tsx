import { type ReactNode, useState } from "react";
import { AcaoEstado } from "@/componentes/AcaoEstado";
import { AjusteNumero } from "@/componentes/AjusteNumero";
import { EscolhaAvatar } from "@/componentes/avatar/EscolhaAvatar";
import type { DadosAvatar } from "@/componentes/avatar/estilos";
import { Bloco } from "@/componentes/Bloco";
import { CampoCodigo } from "@/componentes/CampoCodigo";
import { CampoTexto } from "@/componentes/CampoTexto";
import { Opcoes } from "@/componentes/Opcoes";
import { Tecla } from "@/componentes/Tecla";

const SEM_JOGO = "Não achamos esse jogo. Confere o código?";
const nada = () => {};

/** CEN-13: sem nome, a tecla de entrar fica travada. `children` entra entre o campo e ela. */
export function EntrarComNome({ children }: { children?: ReactNode }) {
  const [nome, setNome] = useState("");
  return (
    <div className="vt-pilha vt-junto">
      <CampoTexto
        rotulo="Seu nome"
        ajuda="É o nome que todos veem no jogo."
        autoComplete="off"
        maxLength={20}
        value={nome}
        onChange={(evento) => setNome(evento.target.value)}
      />
      {children}
      <div>
        <Tecla cor="laranja" motivo={nome.trim() ? undefined : "Falta o seu nome."}>
          ENTRAR
        </Tecla>
      </div>
    </div>
  );
}

export function Codigo({ rotulo, inicial = "" }: { rotulo: string; inicial?: string }) {
  const [codigo, setCodigo] = useState(inicial);
  // CEN-09: aqui, só ZZZZZ não é achado.
  const erro = codigo === "ZZZZZ" ? SEM_JOGO : undefined;
  return <CampoCodigo rotulo={rotulo} valor={codigo} onMudar={setCodigo} erro={erro} />;
}

function Estado({ nome, children }: { nome: string; children: ReactNode }) {
  return (
    <div className="vt-estado">
      <p className="vt-suave">{nome}</p>
      {children}
    </div>
  );
}

export const ESCALAR = {
  acoes: ["ESCALAR", "REMOVER"],
  estados: ["NÃO ESCALADO", "ESCALADO"],
} as const;
const LIGAR = { acoes: ["LIGAR", "DESLIGAR"], estados: ["DESLIGADO", "LIGADO"] } as const;

function Escalar() {
  const [escalado, setEscalado] = useState(false);
  return <AcaoEstado {...ESCALAR} contexto="Ana" ligado={escalado} onMudar={setEscalado} />;
}
function LigarSom() {
  const [som, setSom] = useState(true);
  return <AcaoEstado {...LIGAR} contexto="som" ligado={som} onMudar={setSom} />;
}

/** Os quatro modos da RN-32. */
const MODOS = [
  { valor: "representante", texto: "REPRESENTANTE" },
  { valor: "revezamento", texto: "REVEZAMENTO" },
  { valor: "melhor", texto: "MELHOR TEMPO" },
  { valor: "media", texto: "MÉDIA" },
] as const;

function Modo() {
  const [modo, setModo] = useState<(typeof MODOS)[number]["valor"]>("revezamento");
  return <Opcoes rotulo="Disputa entre equipes" opcoes={MODOS} valor={modo} onMudar={setModo} />;
}

function Limite({ inicial, disabled }: { inicial: number; disabled?: boolean }) {
  const [limite, setLimite] = useState(inicial);
  return (
    <AjusteNumero
      rotulo="Segundos"
      valor={limite}
      min={1}
      max={20}
      casas={2}
      onMudar={setLimite}
      disabled={disabled}
    />
  );
}

const SEMENTES = [
  "Carol",
  "Pedro",
  "Vó Maria",
  "João",
  "Bia",
  "Lucas",
  "Duda",
  "Rafa",
  "Nina",
  "Téo",
  "Malu",
];
const SORTEIO = ["Helena", "Gui", "Sofia", "Miguel", "Laura", "Davi"];

export function MeuAvatar() {
  const [avatar, setAvatar] = useState<DadosAvatar>({ estilo: "fun-emoji", semente: "Carol" });
  return (
    <EscolhaAvatar
      valor={avatar}
      sementes={SEMENTES}
      onMudar={setAvatar}
      sortear={() => SORTEIO[(SORTEIO.indexOf(avatar.semente) + 1) % SORTEIO.length] ?? "Helena"}
    />
  );
}

export function Entradas() {
  return (
    <>
      <Bloco titulo="Campo de texto">
        <div className="vt-pares">
          <EntrarComNome />
          <CampoTexto
            rotulo="Nome"
            defaultValue="ana"
            autoComplete="off"
            maxLength={20}
            erro="Já tem uma Ana nesse jogo, escolhe outro nome"
          />
          <CampoTexto
            rotulo="Nome ou código do jogo"
            defaultValue="Natal 2026"
            autoComplete="off"
            ajuda="O jogo e as 40 rodadas saem da sua lista. Não dá para desfazer."
          />
          <CampoTexto rotulo="Travado" defaultValue="Aninha" disabled />
          <CampoTexto rotulo="E-mail" tipo="email" placeholder="voce@exemplo.com" />
          <CampoTexto
            rotulo="Senha"
            tipo="password"
            autoComplete="off"
            ajuda="Digite e toque no olho: o texto aparece e o cursor fica onde estava."
          />
        </div>
      </Bloco>

      <Bloco titulo="Campo do código">
        <div className="vt-pares vt-dupla">
          <div data-amostra="codigo">
            <Codigo rotulo="Vazio: digite ou cole" />
          </div>
          <Codigo rotulo="Incompleto" inicial="K7M" />
          <Codigo rotulo="Completo" inicial="K7M4Q" />
          <Codigo rotulo="Código que não existe" inicial="ZZZZZ" />
        </div>
      </Bloco>

      <Bloco titulo="Ação e estado">
        <div className="vt-estados vt-largos">
          <Estado nome="Desligada: aperte para ligar">
            <div data-amostra="acao">
              <Escalar />
            </div>
          </Estado>
          <Estado nome="Ligada: a tecla fica pressionada">
            <div data-amostra="acao">
              <LigarSom />
            </div>
          </Estado>
          <Estado nome="Travada, com o motivo">
            <AcaoEstado
              {...ESCALAR}
              contexto="Pedro"
              ligado={false}
              onMudar={nada}
              motivo="Pedro está offline"
            />
          </Estado>
          <Estado nome="Ligada e travada">
            <AcaoEstado {...ESCALAR} contexto="Vó Maria" ligado onMudar={nada} disabled />
          </Estado>
        </div>
      </Bloco>

      <Bloco titulo="Escolha entre opções">
        <div className="vt-pilha">
          <Modo />
          <Opcoes rotulo="Travada" opcoes={MODOS} valor="revezamento" onMudar={nada} disabled />
        </div>
      </Bloco>

      <Bloco titulo="Ajuste de número">
        <div className="vt-estados vt-largos">
          <Estado nome="De 1 a 20">
            <Limite inicial={10} />
          </Estado>
          <Estado nome="No mínimo">
            <Limite inicial={1} />
          </Estado>
          <Estado nome="No máximo">
            <Limite inicial={20} />
          </Estado>
          <Estado nome="Travado">
            <Limite inicial={10} disabled />
          </Estado>
        </div>
      </Bloco>

      <Bloco titulo="Escolha de avatar">
        <MeuAvatar />
      </Bloco>

      <Bloco titulo="Tudo na mesma altura">
        <div className="vt-fileira" data-amostra="linha">
          <div className="vt-campo-curto">
            <CampoTexto rotulo="Seu nome" defaultValue="Aninha" autoComplete="off" maxLength={20} />
          </div>
          <Tecla>SALVAR</Tecla>
          <Limite inicial={10} />
          <div className="vt-codigo-curto">
            <Codigo rotulo="Código do jogo" inicial="K7M4Q" />
          </div>
        </div>
      </Bloco>
    </>
  );
}

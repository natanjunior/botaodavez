import { type ReactNode, useState } from "react";
import { AjusteNumero } from "@/componentes/AjusteNumero";
import { EscolhaAvatar } from "@/componentes/avatar/EscolhaAvatar";
import type { DadosAvatar } from "@/componentes/avatar/estilos";
import { Bloco } from "@/componentes/Bloco";
import { CampoCodigo } from "@/componentes/CampoCodigo";
import { CampoTexto } from "@/componentes/CampoTexto";
import { Opcoes } from "@/componentes/Opcoes";
import { Tecla } from "@/componentes/Tecla";
import { TextoFixo } from "@/componentes/TextoFixo";
import { Switch } from "@/componentes/ui/switch";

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

const TEXTOS_ESCALAR = ["ESCALAR", "✓ ESCALADO"] as const;

/**
 * A tecla de alternância (D-98): o nome fica "ESCALAR <nome>" nos dois estados, pelo conteúdo, e o
 * estado é o `aria-pressed`; afundada, a vista diz "✓ ESCALADO".
 */
export function TeclaEscalar({
  nome,
  escalado,
  onMudar,
  disabled,
  motivo,
}: {
  nome: string;
  escalado: boolean;
  onMudar: (escalado: boolean) => void;
  disabled?: boolean | undefined;
  motivo?: string | undefined;
}) {
  return (
    <Tecla
      cor="cinzaClara"
      pressionada={escalado}
      aria-pressed={escalado}
      disabled={disabled}
      motivo={motivo}
      onClick={() => onMudar(!escalado)}
    >
      {/* O TextoFixo guarda a largura da mais longa: a tecla não muda de tamanho ao alternar. */}
      <span aria-hidden="true">
        <TextoFixo
          opcoes={TEXTOS_ESCALAR}
          atual={escalado ? TEXTOS_ESCALAR[1] : TEXTOS_ESCALAR[0]}
        />
      </span>
      <span className="sr-only">{`ESCALAR ${nome}`}</span>
    </Tecla>
  );
}

function Escalar() {
  const [escalado, setEscalado] = useState(false);
  return <TeclaEscalar nome="Ana" escalado={escalado} onMudar={setEscalado} />;
}

/** A chave liga/desliga, com o rótulo ao lado (o som do celular e do telão). */
function LigarSom() {
  const [som, setSom] = useState(true);
  return (
    <div className="vt-linha">
      <label htmlFor="vt-chave-som">Som</label>
      <Switch id="vt-chave-som" checked={som} onCheckedChange={setSom} />
    </div>
  );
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

const SEMENTES = ["Carol", "Pedro", "Vó Maria", "João", "Bia", "Lucas", "Duda", "Rafa"];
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

      <Bloco titulo="Alternância">
        <div className="vt-estados vt-largos">
          <Estado nome="Tecla de alternância: aperte para escalar">
            <div data-amostra="acao">
              <Escalar />
            </div>
          </Estado>
          <Estado nome="Chave liga/desliga">
            <div data-amostra="acao">
              <LigarSom />
            </div>
          </Estado>
          <Estado nome="Travada, com o motivo">
            <TeclaEscalar
              nome="Pedro"
              escalado={false}
              onMudar={nada}
              motivo="Pedro está offline"
            />
          </Estado>
          <Estado nome="Afundada e travada">
            <TeclaEscalar nome="Vó Maria" escalado onMudar={nada} disabled />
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

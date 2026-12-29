import { AlertDialog } from "radix-ui";
import { type FormEvent, useId, useRef, useState } from "react";
import { CampoTexto } from "./CampoTexto";
import { focar } from "./foco";
import { Tecla } from "./Tecla";
import "./Bloco.css";
import "./Confirmacao.css";

type Digitar = { rotulo: string; aceitos: readonly string[] };

const simplificar = (texto: string) => texto.trim().normalize("NFC").toLocaleLowerCase("pt-BR");

/** Só existe com a janela aberta: reabrir começa com o campo vazio. */
function Formulario({
  digitar,
  textoConfirmar,
  aoConfirmar,
}: {
  digitar: Digitar | undefined;
  textoConfirmar: string;
  aoConfirmar: (digitado: string) => void;
}) {
  const [texto, setTexto] = useState("");
  const idDica = useId();
  const digitado = simplificar(texto);
  const liberada =
    !digitar ||
    (digitado !== "" && digitar.aceitos.some((aceito) => simplificar(aceito) === digitado));

  // O Enter no campo passa pela tecla de confirmar, que segura o envio enquanto travada.
  function enviar(evento: FormEvent) {
    evento.preventDefault();
    // Pelo React, o envio subiria até um formulário em volta de quem abriu a janela.
    evento.stopPropagation();
    // Defesa a mais: um envio que não passe pela tecla também não confirma travado.
    if (!liberada) return;
    aoConfirmar(texto);
  }

  return (
    <form onSubmit={enviar}>
      {digitar && (
        <div className="janela-campo">
          <CampoTexto
            rotulo={digitar.rotulo}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-describedby={idDica}
            value={texto}
            onChange={(evento) => setTexto(evento.target.value)}
          />
          {/* Fica na tela também depois de destravar: a janela não muda de altura. */}
          <p id={idDica} className="janela-dica">
            Para destravar, digite{" "}
            {digitar.aceitos.map((aceito, i) => (
              <span key={aceito}>
                {i > 0 && " ou "}
                <strong>{aceito}</strong>
              </span>
            ))}
            .
          </p>
        </div>
      )}
      <div className="janela-teclas">
        <AlertDialog.Cancel asChild>
          <Tecla cor="cinzaClara">CANCELAR</Tecla>
        </AlertDialog.Cancel>
        <Tecla
          type="submit"
          aria-disabled={!liberada}
          aria-describedby={digitar ? idDica : undefined}
        >
          {textoConfirmar}
        </Tecla>
      </div>
    </form>
  );
}

/** Quem abriu e tudo em volta dele, de dentro para fora. */
function caminhoDe(elemento: Element | null): HTMLElement[] {
  const caminho: HTMLElement[] = [];
  for (let el = elemento; el instanceof HTMLElement; el = el.parentElement) caminho.push(el);
  return caminho;
}

const primeiraTecla = (el: HTMLElement | undefined) =>
  el?.isConnected ? el.querySelector<HTMLElement>("button:not(:disabled)") : null;

/**
 * Se a ação apagou a linha de quem abriu, o foco fica na lista. Sem tecla nela, vai para o título
 * do bloco: outra tecla qualquer não teria a ver com o que a pessoa fazia.
 */
function devolverFoco(caminho: readonly HTMLElement[]) {
  const [origem] = caminho;
  if (origem?.isConnected) {
    focar(origem);
    return;
  }
  const naLista = primeiraTecla(caminho.find((el) => el.matches("ul, ol")));
  if (naLista) {
    focar(naLista);
    return;
  }
  const bloco = caminho.find((el) => el.matches(".bloco"));
  const titulo = bloco?.isConnected && bloco.querySelector<HTMLElement>(".bloco-titulo");
  if (titulo) {
    titulo.tabIndex = -1;
    focar(titulo);
    return;
  }
  // Nem o bloco sobrou: a tecla mais próxima do lugar dele.
  for (const el of caminho) {
    const tecla = primeiraTecla(el);
    if (tecla) {
      focar(tecla);
      return;
    }
  }
}

export function Confirmacao({
  aberta,
  onFechar,
  titulo,
  consequencia,
  textoConfirmar,
  onConfirmar,
  digitar,
  focoAoConfirmar,
}: {
  aberta: boolean;
  /** Roda ao cancelar e também depois de `onConfirmar`. */
  onFechar: () => void;
  titulo: string;
  consequencia: string;
  textoConfirmar: string;
  /** Recebe o texto do campo como foi digitado; vazio quando a janela não tem campo. */
  onConfirmar: (digitado: string) => void;
  /** Só destrava com um destes textos, sem diferenciar maiúsculas nem espaços nas pontas. */
  digitar?: Digitar;
  /**
   * Para onde vai o foco depois de confirmar, em vez de voltar a quem abriu (cancelar volta sempre
   * a quem abriu): a ação que tira a linha de quem abriu só some com ela no retrato seguinte, e um
   * Enter na tecla que ainda está lá reabriria a janela (E5 T12).
   */
  focoAoConfirmar?: () => HTMLElement | null;
}) {
  const caminho = useRef<readonly HTMLElement[]>([]);
  const confirmou = useRef(false);
  return (
    <AlertDialog.Root open={aberta} onOpenChange={(abrir) => !abrir && onFechar()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="janela-fundo">
          {/* Sem Trigger, o Radix não sabe para onde devolver o foco. */}
          <AlertDialog.Content
            className="bloco janela"
            onOpenAutoFocus={() => {
              caminho.current = caminhoDe(document.activeElement);
              confirmou.current = false;
            }}
            onCloseAutoFocus={(evento) => {
              evento.preventDefault();
              const destino = confirmou.current ? focoAoConfirmar?.() : null;
              if (destino?.isConnected) focar(destino);
              else devolverFoco(caminho.current);
            }}
          >
            <AlertDialog.Title className="bloco-titulo janela-titulo">{titulo}</AlertDialog.Title>
            <AlertDialog.Description className="janela-consequencia">
              {consequencia}
            </AlertDialog.Description>
            <Formulario
              digitar={digitar}
              textoConfirmar={textoConfirmar}
              aoConfirmar={(digitado) => {
                confirmou.current = true;
                onConfirmar(digitado);
                onFechar();
              }}
            />
          </AlertDialog.Content>
        </AlertDialog.Overlay>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

import { Dialog } from "radix-ui";
import { useRef } from "react";
import { CREDITOS } from "../componentes/avatar/estilos.ts";
import { Tecla } from "../componentes/Tecla.tsx";
import { FECHAR, SOBRE_TITULO } from "./textos.ts";
import "../componentes/Bloco.css";
import "../componentes/Confirmacao.css";

const CREDITO = CREDITOS["fun-emoji"];

function Link({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noreferrer noopener">
      {children}
    </a>
  );
}

/**
 * O Sobre (spec R2 §5.8): a janela da `Confirmacao` sem pergunta, por isso um `Dialog` (o toque no
 * véu também fecha). Sem `Trigger`, o foco volta a quem abriu por aqui.
 */
export function Sobre({ aberto, onFechar }: { aberto: boolean; onFechar(): void }) {
  const origem = useRef<Element | null>(null);
  return (
    <Dialog.Root open={aberto} onOpenChange={(abrir) => !abrir && onFechar()}>
      <Dialog.Portal>
        <Dialog.Overlay className="janela-fundo">
          <Dialog.Content
            className="bloco janela sobre"
            aria-describedby={undefined}
            onOpenAutoFocus={() => {
              origem.current = document.activeElement;
            }}
            onCloseAutoFocus={(evento) => {
              evento.preventDefault();
              if (origem.current instanceof HTMLElement) origem.current.focus();
            }}
          >
            <Dialog.Title className="bloco-titulo sobre-titulo">{SOBRE_TITULO}</Dialog.Title>
            <p>
              Criado por <strong>Natan</strong>.
            </p>
            <p>
              Avatares adaptados de <Link href={CREDITO.urlObra}>{CREDITO.obra}</Link>, de{" "}
              {CREDITO.autor}, licença <Link href={CREDITO.urlLicenca}>{CREDITO.licenca}</Link>.
            </p>
            <Dialog.Close asChild>
              <Tecla cor="cinzaClara">{FECHAR}</Tecla>
            </Dialog.Close>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

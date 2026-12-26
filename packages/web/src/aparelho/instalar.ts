import { useSyncExternalStore } from "react";
import { armazenamentoSeguro } from "./armazenamento.ts";

/**
 * INSTALAR O APP (spec E6 §6.5, D-86): no Android/Chromium o navegador oferece o pedido pelo
 * `beforeinstallprompt`; no iPhone não há pedido, só os passos do Safari. O evento chega antes de
 * qualquer tela montar, por isso o ouvinte é instalado no import deste módulo (o `main.tsx`).
 */

export type Plataforma = "prompt" | "iphone" | null;

/** Depois de recusar, quanto tempo a tecla fica escondida neste aparelho. */
const RECUSA_VALE_MS = 30 * 24 * 60 * 60 * 1000;
const CHAVE = "bdv:instalar";

export function plataformaDeInstalar(p: {
  userAgent: string;
  maxTouchPoints: number;
  standalone: boolean;
  temPrompt: boolean;
}): Plataforma {
  if (p.standalone) return null;
  if (p.temPrompt) return "prompt";
  // o iPad se diz Mac; o Mac de verdade não tem toque
  const ios =
    /iPhone|iPad|iPod/.test(p.userAgent) ||
    (p.userAgent.includes("Macintosh") && p.maxTouchPoints > 1);
  // no iOS só o Safari instala
  return ios && !/CriOS|FxiOS|EdgiOS/.test(p.userAgent) ? "iphone" : null;
}

type Resposta = { outcome: "accepted" | "dismissed" };

type EventoDeInstalar = Event & {
  prompt(): Promise<Resposta | undefined>;
  userChoice?: Promise<Resposta>;
};

/** O pedido guardado do navegador: só serve uma vez. */
let pedido: EventoDeInstalar | null = null;
let instalado = false;
const ouvintes = new Set<() => void>();

function mudou(): void {
  for (const f of [...ouvintes]) f();
}

window.addEventListener("beforeinstallprompt", (evento) => {
  // sem o aviso do próprio navegador: quem oferece é a tecla
  evento.preventDefault();
  pedido = evento as EventoDeInstalar;
  instalado = false;
  mudou();
});

window.addEventListener("appinstalled", () => {
  pedido = null;
  instalado = true;
  mudou();
});

function noAppInstalado(): boolean {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function recusadoHaPouco(): boolean {
  const quando = Number(armazenamentoSeguro().getItem(CHAVE) ?? Number.NaN);
  return Date.now() - quando < RECUSA_VALE_MS;
}

function plataformaAtual(): Plataforma {
  if (instalado || recusadoHaPouco()) return null;
  return plataformaDeInstalar({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    standalone: noAppInstalado(),
    temPrompt: pedido !== null,
  });
}

function recusar(): void {
  armazenamentoSeguro().setItem(CHAVE, String(Date.now()));
  mudou();
}

async function instalar(): Promise<void> {
  const evento = pedido;
  if (evento === null) return;
  pedido = null;
  try {
    // o Chrome antigo resolve o `prompt()` sem resposta: ela vem no `userChoice`
    const resposta = (await evento.prompt()) ?? (await evento.userChoice);
    if (resposta?.outcome === "dismissed") recusar();
  } catch {
    // o navegador não abriu o pedido: a tecla volta quando ele oferecer de novo
  }
  mudou();
}

function assinar(f: () => void): () => void {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}

export function useInstalar(): {
  plataforma: Plataforma;
  instalar(): Promise<void>;
  recusar(): void;
} {
  const plataforma = useSyncExternalStore(assinar, plataformaAtual);
  return { plataforma, instalar, recusar };
}

/** Só para testes: esquece o pedido guardado e o app instalado. */
export function __zerarInstalar(): void {
  pedido = null;
  instalado = false;
}

import { useEffect, useRef } from "react";
import { lerSonda } from "../aparelho/sonda.ts";

const PARTICULAS = 120;
const DURACAO_MS = 2500;
/** As cores da rodada (DESIGN.md): o dourado da vitória na frente. Lidas do CSS na hora. */
const CORES: readonly (readonly [token: string, reserva: string])[] = [
  ["--dourado", "#f4c430"],
  ["--dourado-brilho", "#fde99f"],
  ["--amarelo", "#ffc21a"],
  ["--verde", "#2fd45a"],
  ["--vermelho", "#d92b20"],
  ["--segmento", "#ff7a2e"],
];

type Particula = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  giro: number;
  vGiro: number;
  largura: number;
  altura: number;
  cor: string;
};

/** Números de 0 a 1 do `crypto` (o projeto não usa `Math.random`). */
function aleatorios(quantos: number): () => number {
  const valores = crypto.getRandomValues(new Uint32Array(quantos));
  let i = 0;
  return () => {
    const v = valores[i % quantos] ?? 0;
    i += 1;
    return v / 2 ** 32;
  };
}

function lerCores(): string[] {
  const estilo = getComputedStyle(document.documentElement);
  return CORES.map(([token, reserva]) => estilo.getPropertyValue(token).trim() || reserva);
}

function reduzirMovimento(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/**
 * Uma chuva de papel picado num `canvas` por cima da tela (spec §6.9). Começa a cada `disparo`
 * maior que o anterior (o valor da montagem não conta), roda ~2,5 s e para o laço. Com "reduzir
 * movimento", não desenha.
 */
export function Confete({ disparo }: { disparo: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const ultimo = useRef(disparo);
  const quadro = useRef<number | null>(null);

  useEffect(() => {
    if (disparo <= ultimo.current) return;
    ultimo.current = disparo;
    if (reduzirMovimento()) return;
    const sonda = lerSonda();
    if (sonda !== undefined) sonda.confetes += 1;
    const el = canvas.current;
    const ctx = el?.getContext("2d") ?? null;
    if (el === null || ctx === null) return;

    const escala = window.devicePixelRatio || 1;
    const largura = window.innerWidth;
    const altura = window.innerHeight;
    el.width = largura * escala;
    el.height = altura * escala;
    const sorte = aleatorios(PARTICULAS * 8);
    const cores = lerCores();
    const particulas: Particula[] = Array.from({ length: PARTICULAS }, () => ({
      x: sorte() * largura,
      y: -20 - sorte() * altura * 0.3,
      vx: (sorte() - 0.5) * 0.25,
      vy: 0.15 + sorte() * 0.25,
      giro: sorte() * Math.PI * 2,
      vGiro: (sorte() - 0.5) * 0.02,
      largura: 6 + sorte() * 6,
      altura: 4 + sorte() * 4,
      cor: cores[Math.floor(sorte() * cores.length)] ?? "#f4c430",
    }));

    if (quadro.current !== null) cancelAnimationFrame(quadro.current);
    let inicio: number | null = null;
    let anterior = 0;
    const passo = (agora: number) => {
      if (inicio === null) {
        inicio = agora;
        anterior = agora;
      }
      const dt = agora - anterior;
      anterior = agora;
      ctx.setTransform(escala, 0, 0, escala, 0, 0);
      ctx.clearRect(0, 0, largura, altura);
      if (agora - inicio >= DURACAO_MS) {
        quadro.current = null;
        return;
      }
      for (const p of particulas) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.giro += p.vGiro * dt;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.giro);
        ctx.fillStyle = p.cor;
        ctx.fillRect(-p.largura / 2, -p.altura / 2, p.largura, p.altura);
        ctx.restore();
      }
      quadro.current = requestAnimationFrame(passo);
    };
    quadro.current = requestAnimationFrame(passo);
  }, [disparo]);

  // Só ao desmontar: um efeito novo do disparo não corta a chuva que já cai.
  useEffect(
    () => () => {
      if (quadro.current !== null) cancelAnimationFrame(quadro.current);
      quadro.current = null;
    },
    [],
  );

  return (
    // biome-ignore lint/a11y/noAriaHiddenOnFocusable: um canvas sem tabIndex não recebe foco; é só enfeite
    <canvas
      ref={canvas}
      className="confete"
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: 10,
      }}
    />
  );
}

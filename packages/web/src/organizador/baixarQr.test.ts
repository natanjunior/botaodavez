import { afterEach, expect, test, vi } from "vitest";
import { baixarQr, nomeDoArquivoQr, pngDoQr } from "./baixarQr.ts";

/** O jsdom não desenha: um canvas falso que conta os quadrados e devolve um PNG. */
function canvasFalso() {
  const ctx = { fillStyle: "", fillRect: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (
    this: HTMLCanvasElement,
    chamar: BlobCallback,
    tipo?: string,
  ) {
    chamar(new Blob(["png"], { type: tipo ?? "image/png" }));
  });
  return ctx;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test("nome do arquivo com o código", () => {
  expect(nomeDoArquivoQr("KHEAM")).toBe("botaodavez-KHEAM.png");
});

test("pngDoQr devolve image/png", async () => {
  const ctx = canvasFalso();
  const blob = await pngDoQr("http://192.168.0.12:5173/KHEAM", 400);
  expect(blob.type).toBe("image/png");
  // o fundo branco e os módulos escuros
  expect(ctx.fillRect.mock.calls.length).toBeGreaterThan(10);
});

test("baixarQr cria e revoga a URL", async () => {
  vi.useFakeTimers();
  canvasFalso();
  const criar = vi.fn(() => "blob:qr");
  const revogar = vi.fn();
  const antes = { criar: URL.createObjectURL, revogar: URL.revokeObjectURL };
  URL.createObjectURL = criar;
  URL.revokeObjectURL = revogar;
  const clique = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    expect(this.download).toBe("botaodavez-KHEAM.png");
    expect(this.href).toBe("blob:qr");
  });
  await baixarQr("KHEAM", "http://192.168.0.12:5173/KHEAM");
  expect(clique).toHaveBeenCalledTimes(1);
  expect(criar).toHaveBeenCalledTimes(1);
  vi.runAllTimers();
  expect(revogar).toHaveBeenCalledWith("blob:qr");
  expect(document.querySelector("a[download]")).toBeNull();
  URL.createObjectURL = antes.criar;
  URL.revokeObjectURL = antes.revogar;
});

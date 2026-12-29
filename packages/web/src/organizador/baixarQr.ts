import { encode } from "uqr";

/** "botaodavez-KHEAM.png". */
export function nomeDoArquivoQr(codigo: string): string {
  return `botaodavez-${codigo}.png`;
}

/**
 * O PNG só do QR, do mesmo `uqr` do `QrCode`: escuro sobre branco, com os 4 módulos de margem da
 * norma, cada módulo um quadrado inteiro de pixels (o QR não borra ao imprimir).
 */
export async function pngDoQr(texto: string, lado = 1024): Promise<Blob> {
  const { size, data } = encode(texto, { border: 4 });
  const modulo = Math.max(1, Math.floor(lado / size));
  const canvas = document.createElement("canvas");
  canvas.width = size * modulo;
  canvas.height = size * modulo;
  const ctx = canvas.getContext("2d");
  if (ctx === null) throw new Error("sem canvas 2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#0c0c0d";
  data.forEach((linha, y) => {
    linha.forEach((escuro, x) => {
      if (escuro) ctx.fillRect(x * modulo, y * modulo, modulo, modulo);
    });
  });
  return new Promise((resolver, rejeitar) => {
    canvas.toBlob((blob) => {
      if (blob === null) rejeitar(new Error("sem PNG"));
      else resolver(blob);
    }, "image/png");
  });
}

/** Baixa o PNG do QR com o nome do jogo: um `<a download>` temporário e a URL revogada. */
export async function baixarQr(codigo: string, link: string): Promise<void> {
  const blob = await pngDoQr(link);
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = nomeDoArquivoQr(codigo);
    a.rel = "noopener";
    document.body.append(a);
    a.click();
    a.remove();
  } finally {
    // depois do clique: o download já tem a URL
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

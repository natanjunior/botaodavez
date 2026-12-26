/** Lê um QR da tela como a câmera leria: foto do elemento e `jsQR`. */
import type { Locator } from "@playwright/test";
import jsQR from "jsqr";

export async function lerQr(alvo: Locator): Promise<string> {
  // um ponto por px de CSS: em 3x seriam milhões de números entre o navegador e o teste
  const foto = await alvo.screenshot({ scale: "css" });
  // o navegador decodifica o PNG: o Node não tem decodificador próprio
  const { pixels, largura, altura } = await alvo.page().evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (letra) => letra.charCodeAt(0));
    const imagem = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const tela = document.createElement("canvas");
    tela.width = imagem.width;
    tela.height = imagem.height;
    const contexto = tela.getContext("2d");
    if (!contexto) throw new Error("sem canvas");
    contexto.drawImage(imagem, 0, 0);
    const { data } = contexto.getImageData(0, 0, tela.width, tela.height);
    return { pixels: Array.from(data), largura: tela.width, altura: tela.height };
  }, foto.toString("base64"));
  const lido = jsQR(Uint8ClampedArray.from(pixels), largura, altura);
  if (lido === null) throw new Error("Nenhum QR no elemento");
  return lido.data;
}

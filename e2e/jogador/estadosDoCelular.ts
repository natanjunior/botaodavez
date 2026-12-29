/**
 * A medida do botão da rodada do celular em cada estado (spec R1 §8): o botão inteiro na primeira
 * tela, a página sem rolar e o mesmo retângulo do estado de referência.
 */
import { expect, type Page } from "@playwright/test";

export type Retangulo = { top: number; left: number; width: number; height: number };

/** A tolerância da comparação do retângulo, em px. */
const TOLERANCIA_PX = 1;

/** O `getBoundingClientRect` do `button.botao-rodada`, o `scrollY` e o `innerHeight`, de uma vez. */
export async function medirBotao(
  page: Page,
): Promise<Retangulo & { scrollY: number; innerHeight: number }> {
  return page.evaluate(() => {
    const botao = document.querySelector("button.botao-rodada");
    if (botao === null) throw new Error("Sem o button.botao-rodada na página");
    const { top, left, width, height } = botao.getBoundingClientRect();
    return { top, left, width, height, scrollY: window.scrollY, innerHeight: window.innerHeight };
  });
}

/** Só o retângulo igual ao `referencia` (1 px), sem o critério da primeira tela. */
export async function conferirRetangulo(
  page: Page,
  estado: string,
  referencia: Retangulo,
): Promise<void> {
  const medida = await medirBotao(page);
  for (const lado of ["top", "left", "width", "height"] as const) {
    expect(
      Math.abs(medida[lado] - referencia[lado]),
      `${estado}: ${lado} ${medida[lado]} (referência ${referencia[lado]})`,
    ).toBeLessThanOrEqual(TOLERANCIA_PX);
  }
}

/** Confere top ≥ 0, bottom ≤ innerHeight, scrollY 0 e o retângulo igual ao `referencia` (1 px). */
export async function conferirBotao(
  page: Page,
  estado: string,
  referencia: Retangulo,
): Promise<void> {
  const medida = await medirBotao(page);
  expect(medida.scrollY, `${estado}: a página rolou`).toBe(0);
  expect(medida.top, `${estado}: o topo do botão saiu da tela`).toBeGreaterThanOrEqual(0);
  expect(
    medida.top + medida.height,
    `${estado}: o pé do botão passou da tela (${medida.innerHeight})`,
  ).toBeLessThanOrEqual(medida.innerHeight);
  await conferirRetangulo(page, estado, referencia);
}

/** Depois de um toque: o ativo não casa com :focus-visible, salvo input e textarea. */
export async function conferirSemAro(page: Page): Promise<void> {
  const ativo = await page.evaluate(() => {
    const el = document.activeElement;
    if (el === null) return { tag: "nenhum", aro: false };
    return { tag: el.tagName.toLowerCase(), aro: el.matches(":focus-visible") };
  });
  // um campo de texto focado por código sempre casa com :focus-visible, e ali o aro é desejado
  if (ativo.tag === "input" || ativo.tag === "textarea") return;
  expect(ativo.aro, `o ${ativo.tag} focado mostra o aro depois do toque`).toBe(false);
}

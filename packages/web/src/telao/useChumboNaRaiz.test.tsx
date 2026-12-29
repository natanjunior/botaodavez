import { render } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { useChumboNaRaiz } from "./useChumboNaRaiz.ts";

function Chumbo() {
  useChumboNaRaiz();
  return null;
}

beforeEach(() => {
  for (const [media, cor] of [
    ["(prefers-color-scheme: light)", "#bfaa88"],
    ["(prefers-color-scheme: dark)", "#2c2e32"],
  ] as const) {
    const m = document.createElement("meta");
    m.name = "theme-color";
    m.media = media;
    m.content = cor;
    document.head.append(m);
  }
  document.documentElement.setAttribute("data-corpo", "bege");
  document.documentElement.style.colorScheme = "light";
});

afterEach(() => {
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.remove();
  document.documentElement.removeAttribute("data-corpo");
  document.documentElement.style.colorScheme = "";
});

const cores = () =>
  [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map((m) => m.content);

test("monta com data-corpo chumbo e color-scheme dark no html e theme-color chumbo", () => {
  render(<Chumbo />);
  const html = document.documentElement;
  expect(html.getAttribute("data-corpo")).toBe("chumbo");
  expect(html.style.colorScheme).toBe("dark");
  expect(cores()).toEqual(["#2c2e32", "#2c2e32"]);
});

test("desmonta e devolve o que havia", () => {
  const { unmount } = render(<Chumbo />);
  unmount();
  const html = document.documentElement;
  expect(html.getAttribute("data-corpo")).toBe("bege");
  expect(html.style.colorScheme).toBe("light");
  expect(cores()).toEqual(["#bfaa88", "#2c2e32"]);
});

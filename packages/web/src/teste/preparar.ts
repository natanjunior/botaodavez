import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// O jsdom não tem, e o RadioGroup do Radix usa dentro de um <form>.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

afterEach(cleanup);

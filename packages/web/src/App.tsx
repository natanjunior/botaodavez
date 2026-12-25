import { RouterProvider } from "@tanstack/react-router";
import { roteador as roteadorPadrao } from "./rotas.tsx";

export function App({ roteador = roteadorPadrao }: { roteador?: typeof roteadorPadrao }) {
  return <RouterProvider router={roteador} />;
}

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// primeiro: o `beforeinstallprompt` chega antes de qualquer tela montar
import "./aparelho/instalar.ts";
import { App } from "./App.tsx";
import { registrarPwa } from "./aparelho/pwa.ts";
import { instalarModalidade } from "./componentes/foco.ts";
import "./estilo/base.css";

const raiz = document.getElementById("root");
if (!raiz) throw new Error("Elemento #root não encontrado no index.html");

// o aro do foco só para quem navega pelo teclado (`foco.css`)
instalarModalidade();

createRoot(raiz).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// o service worker só no build de produção (dev e vitrine sem SW), depois do load
if (import.meta.env.PROD) registrarPwa();

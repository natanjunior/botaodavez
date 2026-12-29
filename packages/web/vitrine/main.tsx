import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/estilo/base.css";
import "./utilitarios.css";
import { Vitrine } from "./Vitrine";

const raiz = document.getElementById("root");
if (!raiz) throw new Error("Elemento #root não encontrado no index.html");

createRoot(raiz).render(
  <StrictMode>
    <Vitrine />
  </StrictMode>,
);

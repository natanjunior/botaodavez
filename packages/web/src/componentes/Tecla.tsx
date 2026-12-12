import type { ComponentProps } from "react";
import "./Tecla.css";

export type VarianteTecla = "normal" | "principal";

export function Tecla({
  variante = "normal",
  type = "button",
  className,
  ...resto
}: ComponentProps<"button"> & { variante?: VarianteTecla }) {
  const classes = ["tecla", variante === "principal" ? "tecla-principal" : "", className ?? ""]
    .filter(Boolean)
    .join(" ");
  return <button type={type} className={classes} {...resto} />;
}

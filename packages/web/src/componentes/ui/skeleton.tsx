import type { ComponentProps } from "react";
import { cn } from "@/componentes/ui/cn";

/*
 * Gerado pelo shadcn/ui (`skeleton`, new-york) e ajustado: parado, sem o pulso do gerado (o
 * `DESIGN.md` só deixa pulsar o amarelo da rodada).
 */
function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="skeleton" className={cn("rounded-md bg-accent", className)} {...props} />;
}

export { Skeleton };

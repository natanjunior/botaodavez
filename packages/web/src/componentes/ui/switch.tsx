import { Switch as SwitchPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/componentes/ui/cn";

/*
 * Gerado pelo shadcn/ui (`switch`, new-york) e ajustado: sem a variante dark do Tailwind (o tom
 * vem dos tokens de função, que já seguem o corpo bege ou chumbo), e com 44 px de altura de toque:
 * o trilho desenhado é só o miolo (`bg-clip-padding`), e o resto da altura é borda transparente.
 */
function Switch({
  className,
  size = "default",
  ...props
}: ComponentProps<typeof SwitchPrimitive.Root> & {
  size?: "sm" | "default";
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      className={cn(
        "peer group/switch inline-flex h-11 shrink-0 items-center rounded-full border-transparent bg-clip-padding px-px transition-all outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-[size=default]:w-8 data-[size=default]:border-y-[calc((2.75rem-1.15rem)/2)] data-[size=sm]:w-6 data-[size=sm]:border-y-[calc((2.75rem-0.875rem)/2)] data-[state=checked]:bg-primary data-[state=unchecked]:bg-input",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          "pointer-events-none block rounded-full bg-background ring-0 transition-transform group-data-[size=default]/switch:size-4 group-data-[size=sm]/switch:size-3 data-[state=checked]:translate-x-[calc(100%-2px)] data-[state=unchecked]:translate-x-0",
        )}
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };

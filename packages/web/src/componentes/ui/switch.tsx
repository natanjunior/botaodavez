import { Switch as SwitchPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/componentes/ui/cn";

/*
 * Gerado pelo shadcn/ui (`switch`, new-york) e ajustado: sem a variante dark do Tailwind (o tom
 * vem dos tokens de função, que já seguem o corpo bege ou chumbo), e com 44 px de altura de toque:
 * o botão tem os 44 px, e o trilho é um `::before` centrado, uma pílula da altura do gerado (por
 * borda transparente, o `rounded-full` da caixa de 44 px não arredondava o miolo). O anel do foco
 * vai no trilho, e o polegar é `relative` para ficar por cima dele. No alto contraste do Windows
 * a cor de fundo some: a borda transparente do trilho e a do polegar viram a cor do texto do
 * sistema, e o trilho ligado fica na cor de realce (`Highlight`).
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
        "peer group/switch relative inline-flex h-11 shrink-0 items-center px-px outline-none before:absolute before:inset-x-0 before:top-1/2 before:-translate-y-1/2 before:rounded-full before:transition-all focus-visible:before:ring-[3px] focus-visible:before:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-[size=default]:w-8 data-[size=default]:before:h-[1.15rem] data-[size=sm]:w-6 data-[size=sm]:before:h-[0.875rem] data-[state=checked]:before:bg-primary data-[state=unchecked]:before:bg-input before:border before:border-transparent forced-colors:data-[state=checked]:before:bg-[Highlight] forced-colors:data-[state=checked]:before:forced-color-adjust-none forced-colors:before:transition-none",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          "pointer-events-none relative block rounded-full border border-transparent bg-background ring-0 transition-transform group-data-[size=default]/switch:size-4 group-data-[size=sm]/switch:size-3 data-[state=checked]:translate-x-[calc(100%-2px)] data-[state=unchecked]:translate-x-0",
        )}
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };

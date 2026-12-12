import { useId } from "react";
import { Switch } from "@/components/ui/switch";
import "./Chave.css";

export function Chave({
  rotulo,
  ligada,
  onMudar,
  desabilitada = false,
}: {
  rotulo: string;
  ligada: boolean;
  onMudar: (ligada: boolean) => void;
  desabilitada?: boolean;
}) {
  const id = useId();
  return (
    <div className="chave" data-desabilitada={desabilitada ? "" : undefined}>
      <label htmlFor={id} className="chave-rotulo">
        {rotulo}
      </label>
      <span className="chave-estado">{ligada ? "Ligado" : "Desligado"}</span>
      <Switch
        id={id}
        className="chave-trilho"
        checked={ligada}
        onCheckedChange={onMudar}
        disabled={desabilitada}
      />
    </div>
  );
}

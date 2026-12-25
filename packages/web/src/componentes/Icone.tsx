import ArrowLeft from "lucide-react/icons/arrow-left";
import Ban from "lucide-react/icons/ban";
import Bell from "lucide-react/icons/bell";
import Check from "lucide-react/icons/check";
import Clock from "lucide-react/icons/clock";
import Copy from "lucide-react/icons/copy";
import Dices from "lucide-react/icons/dices";
import Equal from "lucide-react/icons/equal";
import Eye from "lucide-react/icons/eye";
import EyeOff from "lucide-react/icons/eye-off";
import Flame from "lucide-react/icons/flame";
import Info from "lucide-react/icons/info";
import Minus from "lucide-react/icons/minus";
import OctagonX from "lucide-react/icons/octagon-x";
import Plus from "lucide-react/icons/plus";
import RotateCw from "lucide-react/icons/rotate-cw";
import Share from "lucide-react/icons/share";
import Smartphone from "lucide-react/icons/smartphone";
import Star from "lucide-react/icons/star";
import Trash2 from "lucide-react/icons/trash-2";
import TriangleAlert from "lucide-react/icons/triangle-alert";
import Trophy from "lucide-react/icons/trophy";
import Volume2 from "lucide-react/icons/volume-2";
import VolumeX from "lucide-react/icons/volume-x";
import Wifi from "lucide-react/icons/wifi";
import WifiOff from "lucide-react/icons/wifi-off";
import X from "lucide-react/icons/x";
import type { ComponentType } from "react";

export type NomeIcone =
  | "som"
  | "mudo"
  | "copiar"
  | "voltar"
  | "remover"
  | "certo"
  | "fechar"
  | "alerta"
  | "info"
  | "mais"
  | "menos"
  | "ver"
  | "esconder"
  | "sortear"
  | "relogio"
  | "estrela"
  | "chama"
  | "celular"
  | "comSinal"
  | "semSinal"
  | "girar"
  | "sino"
  | "trofeu"
  | "igual"
  | "ninguem"
  | "parar"
  | "compartilhar";

type Desenho = ComponentType<{ size: string; "aria-hidden": "true"; className: string }>;

const ICONES: Record<NomeIcone, Desenho> = {
  som: Volume2,
  mudo: VolumeX,
  copiar: Copy,
  voltar: ArrowLeft,
  remover: Trash2,
  certo: Check,
  fechar: X,
  alerta: TriangleAlert,
  info: Info,
  mais: Plus,
  menos: Minus,
  ver: Eye,
  esconder: EyeOff,
  sortear: Dices,
  relogio: Clock,
  estrela: Star,
  chama: Flame,
  celular: Smartphone,
  comSinal: Wifi,
  semSinal: WifiOff,
  girar: RotateCw,
  sino: Bell,
  trofeu: Trophy,
  igual: Equal,
  ninguem: Ban,
  parar: OctagonX,
  // o desenho que o Safari usa no Compartilhar: quem procura o botão reconhece (spec E6 §6.5)
  compartilhar: Share,
};

/**
 * Só desenho: quem dá o nome é o texto ao lado ou o rótulo da tecla. O tamanho é em px da letra
 * padrão e cresce com o texto do sistema. O traço acompanha a haste da Barlow 500.
 */
export function Icone({ nome, tamanho = 20 }: { nome: NomeIcone; tamanho?: number }) {
  const Desenho = ICONES[nome];
  return <Desenho size={`${tamanho / 16}rem`} aria-hidden="true" className="icone" />;
}

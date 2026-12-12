import "./Led.css";

export type EstadoLed =
  | "online"
  | "segundoPlano"
  | "reconectando"
  | "offline"
  | "apertou"
  | "aguardando";

export const TEXTO_LED: Record<EstadoLed, string> = {
  online: "Online",
  segundoPlano: "Tela apagada",
  reconectando: "Reconectando",
  offline: "Offline",
  apertou: "Já apertou",
  aguardando: "Aguardando",
};

/** Cada estado tem forma própria, para não depender só da cor. */
function Forma({ estado }: { estado: EstadoLed }) {
  switch (estado) {
    case "online":
      return <circle data-forma="cheio" className="led-luz led-verde" cx="12" cy="12" r="6.5" />;
    case "segundoPlano":
      return (
        <path data-forma="meio" className="led-luz led-ambar" d="M12 5.5a6.5 6.5 0 0 0 0 13z" />
      );
    case "reconectando":
      return (
        <circle
          data-forma="anel-piscando"
          className="led-anel led-ambar led-pisca"
          cx="12"
          cy="12"
          r="5.5"
        />
      );
    case "offline":
      return <circle data-forma="apagado" className="led-apagado" cx="12" cy="12" r="5.5" />;
    case "apertou":
      return (
        <>
          <circle data-forma="cheio-visto" className="led-luz led-verde" cx="12" cy="12" r="7.5" />
          <path className="led-visto" d="M8.2 12.4l2.6 2.6 5-5.6" />
        </>
      );
    case "aguardando":
      return <circle data-forma="anel" className="led-anel led-ambar" cx="12" cy="12" r="5.5" />;
  }
}

export function Led({ estado, mostrarTexto }: { estado: EstadoLed; mostrarTexto?: boolean }) {
  const texto = TEXTO_LED[estado];
  const simbolo = (
    <svg
      className="led-simbolo"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      role={mostrarTexto ? undefined : "img"}
      aria-hidden={mostrarTexto || undefined}
    >
      <title>{texto}</title>
      <circle className="led-soquete" cx="12" cy="12" r="10.5" />
      <Forma estado={estado} />
    </svg>
  );
  if (!mostrarTexto) {
    return <span className="led">{simbolo}</span>;
  }
  return (
    <span className="led">
      {simbolo}
      <span className="led-texto">{texto}</span>
    </span>
  );
}

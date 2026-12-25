/** WebSocket de mentira para os testes da conexão: o teste abre, manda e fecha à mão. */
export class WebSocketFalso extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  static instancias: WebSocketFalso[] = [];

  readonly url: string;
  readyState = WebSocketFalso.CONNECTING;
  binaryType = "blob";
  bufferedAmount = 0;
  extensions = "";
  protocol = "";
  enviadas: string[] = [];
  fechadoCom: number | undefined;

  constructor(url: string) {
    super();
    this.url = url;
    WebSocketFalso.instancias.push(this);
  }

  static ultima(): WebSocketFalso {
    const ws = WebSocketFalso.instancias.at(-1);
    if (ws === undefined) throw new Error("nenhum WebSocketFalso criado");
    return ws;
  }

  send(dado: string) {
    this.enviadas.push(dado);
  }

  close(codigo?: number) {
    this.readyState = WebSocketFalso.CLOSED;
    this.fechadoCom = codigo;
  }

  abrir() {
    this.readyState = WebSocketFalso.OPEN;
    this.dispatchEvent(new Event("open"));
  }

  receber(mensagem: unknown) {
    const data = typeof mensagem === "string" ? mensagem : JSON.stringify(mensagem);
    this.dispatchEvent(new MessageEvent("message", { data }));
  }

  /** O servidor fecha com um código. */
  fecharDoServidor(codigo: number) {
    this.readyState = WebSocketFalso.CLOSED;
    const evento = Object.assign(new Event("close"), { code: codigo, reason: "", wasClean: true });
    this.dispatchEvent(evento);
  }
}

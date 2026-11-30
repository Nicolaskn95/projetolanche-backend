import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

/** Evento Sentry lido do envelope recebido (a terceira linha do envelope). */
export type EventoRecebido = Record<string, unknown> & {
  tags?: Record<string, string>;
  exception?: { values: { type: string; value: string }[] };
};

function lerCorpo(pedido: IncomingMessage): Promise<string> {
  return new Promise((resolver) => {
    const partes: Buffer[] = [];
    pedido.on('data', (parte: Buffer) => partes.push(parte));
    pedido.on('end', () => resolver(Buffer.concat(partes).toString('utf8')));
  });
}

/** GlitchTip simulado em HTTP local: guarda os envelopes; `mudo` nunca responde (serviço lento). */
export class GlitchTipSimulado {
  readonly corpos: string[] = [];
  readonly eventos: EventoRecebido[] = [];
  readonly cabecalhos: IncomingMessage['headers'][] = [];
  readonly urls: string[] = [];
  mudo = false;
  private readonly servidor: Server;

  constructor() {
    this.servidor = createServer((pedido, resposta) => {
      void lerCorpo(pedido).then((corpo) => {
        this.corpos.push(corpo);
        this.cabecalhos.push(pedido.headers);
        this.urls.push(pedido.url ?? '');
        const evento = corpo.split('\n')[2];
        if (evento) this.eventos.push(JSON.parse(evento) as EventoRecebido);
        if (this.mudo) return;
        resposta.setHeader('content-type', 'application/json');
        resposta.end('{}');
      });
    });
  }

  async iniciar(): Promise<void> {
    await new Promise<void>((ok) => this.servidor.listen(0, '127.0.0.1', ok));
  }

  /** DSN que aponta para este servidor local. */
  get dsn(): string {
    const { port } = this.servidor.address() as AddressInfo;
    return `http://chavepublica@127.0.0.1:${port}/1`;
  }

  async esperarEventos(quantidade: number, limiteMs = 3000): Promise<void> {
    const fim = Date.now() + limiteMs;
    while (this.eventos.length < quantidade && Date.now() < fim) {
      await new Promise((ok) => setTimeout(ok, 20));
    }
  }

  async parar(): Promise<void> {
    this.servidor.closeAllConnections();
    await new Promise((ok) => this.servidor.close(ok));
  }
}

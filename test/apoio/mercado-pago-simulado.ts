import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

/** Uma requisição que chegou ao Mercado Pago simulado. */
export interface RequisicaoRecebida {
  readonly metodo: string;
  readonly caminho: string;
  readonly cabecalhos: Record<string, string | string[] | undefined>;
  readonly corpo: unknown;
}

export interface RespostaSimulada {
  readonly status: number;
  readonly corpo?: unknown;
  /** Corpo enviado como está, para simular resposta que não é JSON. */
  readonly texto?: string;
  readonly esperaMs?: number;
  /** Roda antes de responder, para o teste mudar o banco no meio da chamada (seção 11.15). */
  readonly antes?: () => Promise<void>;
}

/**
 * Mercado Pago simulado na fronteira HTTP (seção 9.5): responde o que o teste cadastrou para
 * `METODO /caminho` e guarda cada requisição, para o teste conferir cabeçalhos e corpo.
 */
export async function subirMercadoPagoSimulado() {
  const respostas = new Map<string, RespostaSimulada>();
  const recebidas: RequisicaoRecebida[] = [];

  const servidor: Server = createServer((requisicao, resposta) => {
    const pedaços: Buffer[] = [];
    requisicao.on('data', (pedaço: Buffer) => pedaços.push(pedaço));
    requisicao.on('end', () => {
      const texto = Buffer.concat(pedaços).toString('utf8');
      const caminho = requisicao.url ?? '';
      recebidas.push({
        metodo: requisicao.method ?? '',
        caminho,
        cabecalhos: requisicao.headers,
        corpo: texto === '' ? null : (JSON.parse(texto) as unknown),
      });
      const simulada = respostas.get(`${requisicao.method} ${caminho}`) ?? {
        status: 404,
        corpo: { message: 'não cadastrado no simulado' },
      };
      const responder = () => {
        resposta.writeHead(simulada.status, {
          'Content-Type': 'application/json',
        });
        resposta.end(simulada.texto ?? JSON.stringify(simulada.corpo ?? {}));
      };
      setTimeout(() => {
        void (simulada.antes ?? (() => Promise.resolve()))().then(responder);
      }, simulada.esperaMs ?? 0);
    });
  });
  await new Promise<void>((resolver) =>
    servidor.listen(0, '127.0.0.1', resolver),
  );
  const { port } = servidor.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}`,
    recebidas,
    responder(
      metodo: string,
      caminho: string,
      resposta: RespostaSimulada,
    ): void {
      respostas.set(`${metodo} ${caminho}`, resposta);
    },
    limpar(): void {
      respostas.clear();
      recebidas.length = 0;
    },
    fechar(): Promise<void> {
      servidor.closeAllConnections();
      return new Promise((resolver) => servidor.close(() => resolver()));
    },
  };
}

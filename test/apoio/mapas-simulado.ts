import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface RespostaMapaSimulada {
  readonly status?: number;
  readonly corpo: string;
  readonly esperaMs?: number;
}

/**
 * Provedor de mapas simulado na fronteira HTTP: responde por caminho (`/v1/geocode/search`, `/v1/geocode/reverse`,
 * `/v1/routing`) o que o teste definir e guarda as URLs recebidas (com `apiKey`).
 */
export async function subirMapasSimulado() {
  const respostas = new Map<string, RespostaMapaSimulada>();
  const recebidas: string[] = [];
  const servidor: Server = createServer((requisicao, resposta) => {
    const url = requisicao.url ?? '';
    recebidas.push(url);
    const simulada = respostas.get(url.split('?')[0] ?? '') ?? {
      status: 404,
      corpo: '{}',
    };
    setTimeout(() => {
      resposta.writeHead(simulada.status ?? 200, {
        'Content-Type': 'application/json',
      });
      resposta.end(simulada.corpo);
    }, simulada.esperaMs ?? 0);
  });
  await new Promise<void>((resolver) =>
    servidor.listen(0, '127.0.0.1', resolver),
  );
  const { port } = servidor.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    recebidas,
    responder(caminho: string, resposta: RespostaMapaSimulada): void {
      respostas.set(caminho, resposta);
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

import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

/** Como o servidor simulado responde a um CEP: status, corpo e espera antes de responder. */
export interface RespostaSimulada {
  readonly status?: number;
  readonly corpo: unknown;
  readonly esperaMs?: number;
}

/**
 * ViaCEP simulado na fronteira HTTP (ARQUITETURA-BACKEND.md, seção 2.6): responde em
 * `/ws/<cep>/json/` o que o teste cadastrou e conta as requisições que chegaram.
 */
export async function subirViaCepSimulado() {
  const respostas = new Map<string, RespostaSimulada>();
  const recebidas: string[] = [];

  const servidor: Server = createServer((requisicao, resposta) => {
    const url = requisicao.url ?? '';
    recebidas.push(url);
    const cep = /^\/ws\/(\d{8})\/json\/$/.exec(url)?.[1] ?? '';
    const simulada = respostas.get(cep) ?? { corpo: { erro: true } };
    setTimeout(() => {
      resposta.writeHead(simulada.status ?? 200, {
        'Content-Type': 'application/json',
      });
      resposta.end(JSON.stringify(simulada.corpo));
    }, simulada.esperaMs ?? 0);
  });
  await new Promise<void>((resolver) =>
    servidor.listen(0, '127.0.0.1', resolver),
  );
  const { port } = servidor.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}/ws`,
    recebidas,
    responder(cep: string, resposta: RespostaSimulada): void {
      respostas.set(cep, resposta);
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

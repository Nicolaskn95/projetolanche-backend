import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

/** Como o servidor simulado responde a um CEP: status, corpo e espera antes de responder. */
export interface RespostaSimulada {
  readonly status?: number;
  readonly corpo: unknown;
  readonly esperaMs?: number;
}

/** Onde o serviço simulado atende e o que responde a um CEP que o teste não cadastrou. */
export interface FormaServicoCep {
  /** Caminho antes do CEP, sem barra no fim (`/ws`). */
  readonly prefixo: string;
  /** Caminho depois do CEP (`/json/` no ViaCEP; vazio nos outros). */
  readonly sufixo: string;
  readonly naoCadastrado: RespostaSimulada;
}

/** ViaCEP: `{ erro: true }` com 200 para o CEP desconhecido. */
export const FORMA_VIACEP: FormaServicoCep = {
  prefixo: '/ws',
  sufixo: '/json/',
  naoCadastrado: { corpo: { erro: true } },
};

/** BrasilAPI e OpenCEP: 404 para o CEP desconhecido. */
export const formaCep404 = (prefixo: string): FormaServicoCep => ({
  prefixo,
  sufixo: '',
  naoCadastrado: { status: 404, corpo: {} },
});

/** ViaCEP simulado na fronteira HTTP (ARQUITETURA-BACKEND.md, seção 2.6). */
export function subirViaCepSimulado() {
  return subirServicoCepSimulado(FORMA_VIACEP);
}

/**
 * Serviço de CEP simulado na fronteira HTTP: responde em `<prefixo>/<cep><sufixo>` o que o teste
 * cadastrou e conta as requisições que chegaram.
 */
export async function subirServicoCepSimulado(forma: FormaServicoCep) {
  const respostas = new Map<string, RespostaSimulada>();
  const recebidas: string[] = [];

  const servidor: Server = createServer((requisicao, resposta) => {
    const url = requisicao.url ?? '';
    recebidas.push(url);
    const cep =
      new RegExp(`^${forma.prefixo}/(\\d{8})${forma.sufixo}$`).exec(url)?.[1] ??
      '';
    const simulada = respostas.get(cep) ?? forma.naoCadastrado;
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
    url: `http://127.0.0.1:${port}${forma.prefixo}`,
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

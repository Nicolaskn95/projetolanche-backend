import type { INestApplication } from '@nestjs/common';
import { io, type Socket } from 'socket.io-client';
import type { App } from 'supertest/types';

import {
  CAMINHO_TEMPO_REAL,
  respostaErroSchema,
  type RespostaErro,
} from '../../src/contratos';
import { lerConfiguracao } from '../../src/compartilhado/configuracao/configuracao';
import { assinarTokenDeTeste } from './sessao-ativa-de-teste';

/** Põe a aplicação para ouvir numa porta livre e devolve o endereço base. */
export async function escutar(app: INestApplication<App>): Promise<string> {
  await app.listen(0, '127.0.0.1');
  return app.getUrl();
}

export interface OpcoesConexao {
  readonly origem?: string;
  readonly caminho?: string;
}

/** Cliente Socket.io como o do front-end, sem reconexão, para o teste ver cada recusa. */
export function conectar(
  base: string,
  namespace: string,
  auth?: object,
  {
    origem = lerConfiguracao(process.env).urlFrontend,
    caminho = CAMINHO_TEMPO_REAL,
  }: OpcoesConexao = {},
): Socket {
  return io(`${base}${namespace}`, {
    path: caminho,
    auth,
    transports: ['websocket'],
    extraHeaders: { origin: origem },
    reconnection: false,
    forceNew: true,
    timeout: 3000,
  });
}

/** Espera a conexão ser aceita. */
export function conectado(socket: Socket): Promise<Socket> {
  return new Promise((resolver, rejeitar) => {
    socket.once('connect', () => resolver(socket));
    socket.once('connect_error', rejeitar);
  });
}

/** Espera a recusa e devolve o `message` e o `data` do connect_error. */
export function recusado(
  socket: Socket,
): Promise<{ readonly message: string; readonly data: unknown }> {
  return new Promise((resolver, rejeitar) => {
    socket.once('connect', () =>
      rejeitar(new Error('A conexão era para ser recusada.')),
    );
    socket.once('connect_error', (erro: Error & { data?: unknown }) =>
      resolver({ message: erro.message, data: erro.data }),
    );
  });
}

/** Confere a recusa no formato do contrato (comum/tempo-real.ts) e devolve o corpo do erro. */
export async function recusadoCom(
  socket: Socket,
  codigo: string,
): Promise<RespostaErro> {
  const { message, data } = await recusado(socket);
  expect(message).toBe(codigo);
  const corpo = respostaErroSchema.parse(data);
  expect(corpo.codigo).toBe(codigo);
  return corpo;
}

/** Os eventos `nome` que chegarem ao socket, na ordem. */
export function eventos(socket: Socket, nome: string): unknown[] {
  const recebidos: unknown[] = [];
  socket.on(nome, (carga: unknown) => recebidos.push(carga));
  return recebidos;
}

/** Espera até `condicao` valer ou o tempo acabar; depois o teste confere o que chegou. */
export async function aguardar(
  condicao: () => boolean,
  limiteMs = 2000,
): Promise<void> {
  const inicio = Date.now();
  while (!condicao() && Date.now() - inicio < limiteMs) {
    await new Promise((resolver) => setTimeout(resolver, 20));
  }
}

/** Tempo para um evento que não deve chegar ter chegado, se fosse chegar. */
export const ESPERA_SEM_EVENTO_MS = 300;

export function semEvento(): Promise<void> {
  return new Promise((resolver) => setTimeout(resolver, ESPERA_SEM_EVENTO_MS));
}

/** Token de acesso de lojista assinado com o segredo da aplicação, com `iat` e validade escolhidos. */
export function tokenLojista(
  tenantId: string,
  { iat, validadeSegundos }: { iat: number; validadeSegundos?: number },
): string {
  return assinarTokenDeTeste(
    { sub: 'aaaaaaaaaaaaaaaaaaaaaaaa', papel: 'lojista', tenantId },
    { segredo: lerConfiguracao(process.env).jwtSegredo, iat, validadeSegundos },
  );
}

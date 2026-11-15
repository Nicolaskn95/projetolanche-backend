import type { INestApplication } from '@nestjs/common';
import type { Redis } from 'ioredis';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  respostaErroSchema,
  rotaCadastrarLojista,
  rotaEntrar,
  rotaRedefinirSenha,
  rotaSolicitarRecuperacaoSenha,
  type DefinicaoRota,
} from '../../../../src/contratos';
import { CONEXAO_REDIS } from '../../../../src/compartilhado/filas/conexao-redis';
import { subirAplicacao } from '../../../apoio/aplicacao-teste';

const ROTAS_LIMITADAS: [string, DefinicaoRota][] = [
  ['rotaEntrar', rotaEntrar],
  ['rotaCadastrarLojista', rotaCadastrarLojista],
  ['rotaSolicitarRecuperacaoSenha', rotaSolicitarRecuperacaoSenha],
  ['rotaRedefinirSenha', rotaRedefinirSenha],
];

describe('limite de requisições nas rotas públicas de autenticação (aplicação inteira, Redis de teste)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await subirAplicacao();
  });

  afterAll(async () => {
    await app.close();
  });

  // Corpo vazio: reprovado no esquema (400), sem tocar no banco nem na fila.
  const chamar = (rota: DefinicaoRota) =>
    request(app.getHttpServer()).post(rota.caminho).send({});

  async function chamarVezes(rota: DefinicaoRota, vezes: number) {
    const status: number[] = [];
    for (let vez = 0; vez < vezes; vez += 1) {
      status.push((await chamar(rota)).status);
    }
    return status;
  }

  it.each(ROTAS_LIMITADAS)(
    '%s responde 429 LIMITE_REQUISICOES depois de 10 requisições no minuto',
    async (_nome, rota) => {
      expect(await chamarVezes(rota, 10)).toEqual(Array(10).fill(400));

      const resposta = await chamar(rota);

      expect(resposta.status).toBe(429);
      expect(respostaErroSchema.parse(resposta.body)).toEqual({
        codigo: 'LIMITE_REQUISICOES',
        mensagem:
          'Muitas tentativas seguidas. Aguarde um minuto e tente de novo.',
        detalhes: [],
      });
    },
  );

  it('o limite de uma rota não consome o das outras', async () => {
    await chamarVezes(rotaEntrar, 11);

    for (const [, rota] of ROTAS_LIMITADAS.slice(1)) {
      expect((await chamar(rota)).status).toBe(400);
    }
  });
});

describe('limite de requisições com o Redis fora do ar (aplicação inteira)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await subirAplicacao();
    // Conexão encerrada: todo comando do contador falha na hora, como com o Redis fora do ar.
    app.get<Redis>(CONEXAO_REDIS).disconnect();
  });

  afterAll(async () => {
    await app.close();
  });

  it('deixa a requisição seguir (falha aberta), em vez de responder 500', async () => {
    for (let vez = 0; vez < 11; vez += 1) {
      const resposta = await request(app.getHttpServer())
        .post(rotaEntrar.caminho)
        .send({});
      expect(resposta.status).toBe(400);
    }
  });
});

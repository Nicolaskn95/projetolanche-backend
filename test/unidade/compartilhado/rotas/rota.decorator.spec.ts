import { Controller, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';

import type { DefinicaoRota } from '../../../../src/contratos';
import { configurarAplicacao } from '../../../../src/compartilhado/configurar-aplicacao';
import { Rota } from '../../../../src/compartilhado/rotas/rota.decorator';
import { CONFIGURACAO_TESTE } from '../../../apoio/configuracao-teste';
import { rotaTestePublica } from '../../../apoio/controlador-acesso-teste';

const rotaTesteSemCache = {
  ...rotaTestePublica,
  caminho: '/api/publico/teste-sem-cache',
} as const satisfies DefinicaoRota;

@Controller()
class ControladorCacheTeste {
  @Rota(rotaTesteSemCache, { semCache: true })
  semCache(): object {
    return { semCache: true };
  }

  @Rota(rotaTestePublica)
  comum(): object {
    return { comum: true };
  }
}

describe('Rota: opção sem cache (contrato "Sem cache", ex: rotaObterPedidoAcompanhamento)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      controllers: [ControladorCacheTeste],
    }).compile();
    const aplicacao = modulo.createNestApplication<NestExpressApplication>({
      logger: false,
    });
    configurarAplicacao(aplicacao, CONFIGURACAO_TESTE);
    app = aplicacao;
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('com semCache, a resposta proíbe guardar cópia: Cache-Control no-store', async () => {
    const resposta = await request(app.getHttpServer()).get(
      '/api/publico/teste-sem-cache',
    );

    expect(resposta.status).toBe(200);
    expect(resposta.headers['cache-control']).toBe('no-store');
  });

  it('sem a opção, a rota não ganha Cache-Control', async () => {
    const resposta = await request(app.getHttpServer()).get(
      '/api/publico/teste-acesso',
    );

    expect(resposta.status).toBe(200);
    expect(resposta.headers['cache-control']).toBeUndefined();
  });
});

import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  respostaErroSchema,
  saudeSaidaSchema,
} from '../../../../src/contratos';
import { subirAplicacao } from '../../../apoio/aplicacao-teste';

describe('GET /api/saude (aplicação inteira, contra o docker-compose)', () => {
  let app: INestApplication<App> | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('usa o banco de teste, nunca o de desenvolvimento', async () => {
    app = await subirAplicacao();

    expect(app.get<Connection>(getConnectionToken()).name).toBe(
      'projetolanche_teste',
    );
  });

  it('responde 200 com MongoDB e Redis operantes', async () => {
    app = await subirAplicacao();

    const resposta = await request(app.getHttpServer()).get('/api/saude');

    expect(resposta.status).toBe(200);
    const saude = saudeSaidaSchema.parse(resposta.body);
    expect(saude.situacao).toBe('operante');
    expect(saude.componentes).toEqual({
      aplicacao: { situacao: 'operante' },
      mongodb: { situacao: 'operante' },
      redis: { situacao: 'operante' },
    });
    expect(Math.abs(Date.parse(saude.verificadoEm) - Date.now())).toBeLessThan(
      5000,
    );
  });

  it('responde 503 com o mesmo corpo, dentro do tempo limite, quando o Redis não está acessível', async () => {
    app = await subirAplicacao({ redisUrl: 'redis://127.0.0.1:1' });
    const inicio = Date.now();

    const resposta = await request(app.getHttpServer()).get('/api/saude');

    expect(Date.now() - inicio).toBeLessThan(3000);
    expect(resposta.status).toBe(503);
    const saude = saudeSaidaSchema.parse(resposta.body);
    expect(saude.situacao).toBe('inoperante');
    expect(saude.componentes.redis.situacao).toBe('inoperante');
    expect(saude.componentes.mongodb.situacao).toBe('operante');
  });

  it('responde 404 ROTA_NAO_ENCONTRADA no formato do contrato', async () => {
    app = await subirAplicacao();

    const resposta = await request(app.getHttpServer()).get(
      '/api/rota-que-nao-existe',
    );

    expect(resposta.status).toBe(404);
    expect(respostaErroSchema.parse(resposta.body).codigo).toBe(
      'ROTA_NAO_ENCONTRADA',
    );
  });
});

import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  respostaErroSchema,
  saudeSaidaSchema,
} from '../../../../../../src/contratos';
import { configurarAplicacao } from '../../../../../../src/compartilhado/configurar-aplicacao';
import type { Configuracao } from '../../../../../../src/compartilhado/configuracao/configuracao';
import {
  RELOGIO,
  type Relogio,
} from '../../../../../../src/compartilhado/tempo/relogio.porta';
import { TempoModule } from '../../../../../../src/compartilhado/tempo/tempo.module';
import {
  VERIFICADOR_MONGODB,
  VERIFICADOR_REDIS,
} from '../../../../../../src/modulos/saude/aplicacao/portas/verificador-componente.porta';
import { SaudeModule } from '../../../../../../src/modulos/saude/saude.module';
import { RegistroFalso } from '../../../../../apoio/registro.falso';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import { VerificadorComponenteFalso } from '../../../../../apoio/verificador-componente.falso';

const configuracao: Configuracao = {
  ambiente: 'test',
  porta: 0,
  urlFrontend: 'http://localhost:3000',
  mongodbUrl: 'mongodb://nao-usado:27018/teste',
  redisUrl: 'redis://nao-usado:6379',
};

class RelogioQuebrado implements Relogio {
  agora(): Date {
    throw new Error('relógio quebrado: detalhe técnico');
  }
}

describe('GET /api/saude (HTTP, com adaptadores falsos)', () => {
  let app: INestApplication<App>;
  let mongodb: VerificadorComponenteFalso;
  let redis: VerificadorComponenteFalso;
  let registro: RegistroFalso;

  async function subir(relogio: Relogio = new RelogioFixo()): Promise<void> {
    mongodb = new VerificadorComponenteFalso();
    redis = new VerificadorComponenteFalso();
    registro = new RegistroFalso();
    const modulo = await Test.createTestingModule({
      imports: [TempoModule, SaudeModule],
    })
      .overrideProvider(VERIFICADOR_MONGODB)
      .useValue(mongodb)
      .overrideProvider(VERIFICADOR_REDIS)
      .useValue(redis)
      .overrideProvider(RELOGIO)
      .useValue(relogio)
      .compile();
    app = modulo.createNestApplication({ logger: registro });
    configurarAplicacao(app, configuracao);
    await app.init();
  }

  afterEach(async () => {
    await app.close();
  });

  it('responde 200 com tudo operante, no formato do contrato', async () => {
    await subir();

    const resposta = await request(app.getHttpServer()).get('/api/saude');

    expect(resposta.status).toBe(200);
    expect(saudeSaidaSchema.parse(resposta.body)).toEqual({
      situacao: 'operante',
      componentes: {
        aplicacao: { situacao: 'operante' },
        mongodb: { situacao: 'operante' },
        redis: { situacao: 'operante' },
      },
      verificadoEm: '2026-11-14T22:30:00.000Z',
    });
  });

  it('responde 503 com o mesmo corpo de saúde quando um componente falha', async () => {
    await subir();
    mongodb.passarA('falha');

    const resposta = await request(app.getHttpServer()).get('/api/saude');

    expect(resposta.status).toBe(503);
    const saude = saudeSaidaSchema.parse(resposta.body);
    expect(saude.situacao).toBe('inoperante');
    expect(saude.componentes.mongodb.situacao).toBe('inoperante');
    expect(saude.componentes.redis.situacao).toBe('operante');
  });

  it.each(['/api/inexistente', '/saude'])(
    'responde 404 ROTA_NAO_ENCONTRADA para %s, sem registrar erro',
    async (caminho) => {
      await subir();

      const resposta = await request(app.getHttpServer()).get(caminho);

      expect(resposta.status).toBe(404);
      expect(respostaErroSchema.parse(resposta.body)).toEqual({
        codigo: 'ROTA_NAO_ENCONTRADA',
        mensagem: 'Rota não encontrada.',
        detalhes: [],
      });
      expect(registro.erros).toEqual([]);
    },
  );

  it('responde 400 VALIDACAO a um corpo JSON malformado, sem registrar erro', async () => {
    await subir();

    const resposta = await request(app.getHttpServer())
      .post('/api/saude')
      .set('Content-Type', 'application/json')
      .send('{ruim');

    expect(resposta.status).toBe(400);
    expect(respostaErroSchema.parse(resposta.body).codigo).toBe('VALIDACAO');
    expect(registro.erros).toEqual([]);
  });

  it('responde 500 ERRO_INTERNO em falha inesperada, com o detalhe técnico só no log', async () => {
    await subir(new RelogioQuebrado());

    const resposta = await request(app.getHttpServer()).get('/api/saude');

    expect(resposta.status).toBe(500);
    expect(respostaErroSchema.parse(resposta.body).codigo).toBe('ERRO_INTERNO');
    expect(JSON.stringify(resposta.body)).not.toContain('relógio quebrado');
    expect(registro.erros.join('\n')).toContain(
      'relógio quebrado: detalhe técnico',
    );
  });

  it('libera o CORS com credenciais para a origem do front-end', async () => {
    await subir();

    const resposta = await request(app.getHttpServer())
      .options('/api/saude')
      .set('Origin', 'http://localhost:3000')
      .set('Access-Control-Request-Method', 'GET');

    expect(resposta.headers['access-control-allow-origin']).toBe(
      'http://localhost:3000',
    );
    expect(resposta.headers['access-control-allow-credentials']).toBe('true');
  });

  it('não libera o CORS para outra origem', async () => {
    await subir();

    const resposta = await request(app.getHttpServer())
      .get('/api/saude')
      .set('Origin', 'http://site-qualquer.exemplo');

    expect(resposta.headers['access-control-allow-origin']).not.toBe(
      'http://site-qualquer.exemplo',
    );
  });
});

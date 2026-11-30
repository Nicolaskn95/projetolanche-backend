import { Body, Controller, Post } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Queue, Worker, type Job } from 'bullmq';
import request from 'supertest';

import { FiltroErros } from '../../../../src/compartilhado/erros/filtro-erros';
import { ligarRegistroErros } from '../../../../src/compartilhado/observabilidade/registrar-erro';
import {
  opcoesSentry,
  RegistroErrosSentry,
} from '../../../../src/compartilhado/observabilidade/registro-erros.sentry';
import {
  ConsumidorEstornosPix,
  type DadosEstorno,
} from '../../../../src/modulos/pedidos/infraestrutura/entrada/consumidor-estornos-pix';
import type { EstornarPagamentoPix } from '../../../../src/modulos/pedidos/aplicacao/casos-de-uso/estornar-pagamento-pix.caso-de-uso';
import { GlitchTipSimulado } from '../../../apoio/glitchtip-simulado';

const FILA = 'teste-registro-erros';

@Controller('quebra')
class ControladorQuebrado {
  @Post()
  quebrar(@Body() _corpo: unknown): never {
    throw new Error('falha inesperada');
  }
}

describe('erros inesperados no GlitchTip (RNF13, RNF09)', () => {
  const glitchtip = new GlitchTipSimulado();
  let app: NestExpressApplication;
  let registro: RegistroErrosSentry;

  beforeAll(async () => {
    await glitchtip.iniciar();
    registro = new RegistroErrosSentry(
      opcoesSentry({
        dsn: glitchtip.dsn,
        ambiente: 'test',
        release: '0.0.0-teste',
        limiteEnvioMs: 300,
      }),
    );
    ligarRegistroErros(registro);
    const modulo = await Test.createTestingModule({
      controllers: [ControladorQuebrado],
    }).compile();
    app = modulo.createNestApplication<NestExpressApplication>({
      logger: false,
    });
    app.useGlobalFilters(new FiltroErros());
    await app.init();
  });

  afterAll(async () => {
    ligarRegistroErros(null);
    await app.close();
    await glitchtip.parar();
  });

  beforeEach(() => {
    glitchtip.mudo = false;
    glitchtip.corpos.length = 0;
    glitchtip.eventos.length = 0;
  });

  const quebrar = () =>
    request(app.getHttpServer())
      .post('/quebra?whatsapp=5511900000000')
      .set('Cookie', 'sessao=segredo-da-sessao')
      .set('Authorization', 'Bearer token-secreto')
      .send({ nome: 'Maria da Silva', email: 'maria@example.com' });

  it('ERRO_INTERNO numa rota chega uma vez, sem corpo, cabeçalhos, cookies, query, IP nem migalhas', async () => {
    const resposta = await quebrar();
    await registro.descarregar(2000);
    await glitchtip.esperarEventos(1);

    expect(resposta.status).toBe(500);
    expect(glitchtip.eventos).toHaveLength(1);
    const [evento] = glitchtip.eventos;
    expect(evento?.exception?.values[0]?.value).toBe('falha inesperada');
    for (const campo of ['request', 'user', 'breadcrumbs']) {
      expect(evento).not.toHaveProperty(campo);
    }
    const tudo = glitchtip.corpos.join('\n');
    for (const dado of [
      'Maria da Silva',
      'maria@example.com',
      'segredo-da-sessao',
      'token-secreto',
      '5511900000000',
      'ip_address',
      '127.0.0.1',
    ]) {
      expect(tudo).not.toContain(dado);
    }
  });

  it('job com todas as tentativas esgotadas chega uma vez, com tenantId e a fila como etiquetas', async () => {
    const conexao = { url: process.env.REDIS_URL };
    const fila = new Queue(FILA, { connection: conexao });
    await fila.obliterate({ force: true });
    const consumidor = new ConsumidorEstornosPix({
      executar: () => Promise.reject(new Error('provedor fora do ar')),
      registrarFalha: () => Promise.resolve({ tipo: 'estornado' }),
    } as unknown as EstornarPagamentoPix);
    const worker = new Worker<DadosEstorno>(
      FILA,
      (job: Job<DadosEstorno>) => consumidor.process(job),
      { connection: conexao },
    );
    worker.on('failed', (job, erro) => {
      void consumidor.aoFalhar(job, erro);
    });

    try {
      await fila.add(
        'estornar-pagamento',
        { tenantId: 'loja-1', pagamentoId: 'pag-1' } as DadosEstorno,
        { attempts: 3, backoff: { type: 'fixed', delay: 10 } },
      );
      await glitchtip.esperarEventos(1, 8000);
      await new Promise((ok) => setTimeout(ok, 300));
    } finally {
      await worker.close();
      await fila.obliterate({ force: true });
      await fila.close();
    }

    expect(glitchtip.eventos).toHaveLength(1);
    expect(glitchtip.eventos[0]?.tags).toEqual({
      tenantId: 'loja-1',
      fila: FILA,
      job: 'estornar-pagamento',
    });
  });

  it('GlitchTip sem responder não atrasa a resposta da rota', async () => {
    glitchtip.mudo = true;
    const inicio = Date.now();

    const resposta = await quebrar();

    expect(resposta.status).toBe(500);
    expect(Date.now() - inicio).toBeLessThan(250);
    await glitchtip.esperarEventos(1);
    expect(glitchtip.eventos).toHaveLength(1);
  });
});

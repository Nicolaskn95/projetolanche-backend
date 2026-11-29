import { Controller, Get, Logger } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { FiltroErros } from '../../../../src/compartilhado/erros/filtro-erros';
import { LoggerJson } from '../../../../src/compartilhado/observabilidade/logger-json';
import { RelogioFixo } from '../../../apoio/relogio.fixo';

@Controller('quebra')
class ControladorQuebrado {
  private readonly registro = new Logger('ControladorQuebrado');

  @Get('erro')
  erro(): never {
    throw Object.assign(new Error('E11000 dup key: whatsapp 5511900000000'), {
      name: 'MongoServerError',
      code: 11000,
    });
  }

  @Get('pilha')
  pilha(): never {
    throw new Error('falha inesperada');
  }

  @Get('log')
  log(): { ok: true } {
    this.registro.log('Rota chamada.');
    return { ok: true };
  }
}

interface LinhaLida {
  nivel: string;
  contexto: string;
  mensagem: string;
  instante: string;
  erro?: { nome: string; codigo?: number; pilha?: string };
}

describe('logs estruturados (RNF13, RNF09)', () => {
  let app: NestExpressApplication;
  let linhas: string[];

  beforeAll(async () => {
    linhas = [];
    const modulo = await Test.createTestingModule({
      controllers: [ControladorQuebrado],
    }).compile();
    app = modulo.createNestApplication<NestExpressApplication>({
      logger: false,
    });
    app.useLogger(
      new LoggerJson(
        new RelogioFixo(new Date('2026-11-29T22:00:00.000Z')),
        false,
        (linha) => linhas.push(linha),
      ),
    );
    app.useGlobalFilters(new FiltroErros());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    linhas.length = 0;
  });

  const lidas = (): LinhaLida[] =>
    linhas.map((linha) => JSON.parse(linha) as LinhaLida);

  it('erro inesperado: resposta ERRO_INTERNO e uma linha de erro com a pilha', async () => {
    const resposta = await request(app.getHttpServer()).get('/quebra/pilha');

    expect(resposta.status).toBe(500);
    expect((resposta.body as { codigo: string }).codigo).toBe('ERRO_INTERNO');
    const erros = lidas().filter((l) => l.nivel === 'erro');
    expect(erros).toHaveLength(1);
    expect(erros[0]?.contexto).toBe('FiltroErros');
    expect(erros[0]?.erro?.pilha).toContain('falha inesperada');
  });

  it('erro do MongoDB com chave duplicada sai só com nome e código, sem o número', async () => {
    await request(app.getHttpServer()).get('/quebra/erro');

    expect(linhas.join('\n')).not.toContain('5511900000000');
    expect(lidas().find((l) => l.nivel === 'erro')?.erro).toEqual({
      nome: 'MongoServerError',
      codigo: 11000,
    });
  });

  it('toda linha escrita é um JSON de uma linha com instante, nivel, contexto e mensagem', async () => {
    await request(app.getHttpServer()).get('/quebra/log');
    await request(app.getHttpServer()).get('/quebra/pilha');

    expect(linhas.length).toBeGreaterThan(1);
    for (const linha of linhas) {
      expect(linha).not.toContain('\n');
      expect(Object.keys(JSON.parse(linha) as object).slice(0, 4)).toEqual([
        'instante',
        'nivel',
        'contexto',
        'mensagem',
      ]);
    }
  });
});

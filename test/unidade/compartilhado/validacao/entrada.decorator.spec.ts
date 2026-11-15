import { Controller, Req, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Request } from 'express';
import request from 'supertest';
import type { App } from 'supertest/types';
import { z } from 'zod';

import {
  respostaErroSchema,
  type DefinicaoRota,
} from '../../../../src/contratos';
import { configurarAplicacao } from '../../../../src/compartilhado/configurar-aplicacao';
import { Rota } from '../../../../src/compartilhado/rotas/rota.decorator';
import { Entrada } from '../../../../src/compartilhado/validacao/entrada.decorator';
import { CONFIGURACAO_TESTE } from '../../../apoio/configuracao-teste';

const rotaDeTeste = {
  metodo: 'POST',
  caminho: '/api/teste/:codigo',
  acesso: 'publico',
  descricao: 'Rota usada só neste teste.',
  entrada: {
    parametros: z.object({ codigo: z.string().regex(/^\d+$/, 'Só dígitos.') }),
    consulta: z.object({ ordem: z.enum(['asc', 'desc'], 'Ordem inválida.') }),
    corpo: z.object({
      nome: z.string().trim().min(2, 'Nome curto.'),
      idade: z.number().int('Idade inteira.'),
    }),
  },
  saida: { status: 201 },
  erros: ['VALIDACAO'],
} as const satisfies DefinicaoRota;

const rotaSemEntrada = {
  ...rotaDeTeste,
  caminho: '/api/teste-sem-entrada',
  entrada: {},
} as const satisfies DefinicaoRota;

@Controller()
class ControladorDeTeste {
  @Rota(rotaDeTeste)
  receber(
    @Entrada(rotaDeTeste, 'parametros') parametros: unknown,
    @Entrada(rotaDeTeste, 'consulta') consulta: unknown,
    @Entrada(rotaDeTeste, 'corpo') corpo: unknown,
    @Req() requisicao: Request,
  ): unknown {
    return { parametros, consulta, corpo, cookies: requisicao.cookies };
  }
}

describe('Entrada (validação da entrada das rotas com o esquema do contrato)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({
      controllers: [ControladorDeTeste],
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

  it('entrega ao controlador a entrada já convertida pelo esquema, e os cookies lidos', async () => {
    const resposta = await request(app.getHttpServer())
      .post('/api/teste/42?ordem=desc')
      .set('Cookie', 'sessao_renovacao=abc; outro=1')
      .send({ nome: '  Ana  ', idade: 30 });

    expect(resposta.status).toBe(201);
    expect(resposta.body).toEqual({
      parametros: { codigo: '42' },
      consulta: { ordem: 'desc' },
      corpo: { nome: 'Ana', idade: 30 },
      cookies: { sessao_renovacao: 'abc', outro: '1' },
    });
  });

  it('responde VALIDACAO com um detalhe por problema do corpo', async () => {
    const resposta = await request(app.getHttpServer())
      .post('/api/teste/42?ordem=asc')
      .send({ nome: ' A ', idade: 1.5 });

    expect(resposta.status).toBe(400);
    expect(respostaErroSchema.parse(resposta.body)).toEqual({
      codigo: 'VALIDACAO',
      mensagem: 'Confira os campos informados.',
      detalhes: [
        { campo: 'nome', mensagem: 'Nome curto.' },
        { campo: 'idade', mensagem: 'Idade inteira.' },
      ],
    });
  });

  it('valida os parâmetros do caminho', async () => {
    const resposta = await request(app.getHttpServer())
      .post('/api/teste/abc?ordem=asc')
      .send({ nome: 'Ana', idade: 30 });

    expect(resposta.status).toBe(400);
    expect(respostaErroSchema.parse(resposta.body).detalhes).toEqual([
      { campo: 'codigo', mensagem: 'Só dígitos.' },
    ]);
  });

  it('valida a query string', async () => {
    const resposta = await request(app.getHttpServer())
      .post('/api/teste/42?ordem=outra')
      .send({ nome: 'Ana', idade: 30 });

    expect(resposta.status).toBe(400);
    expect(respostaErroSchema.parse(resposta.body).detalhes).toEqual([
      { campo: 'ordem', mensagem: 'Ordem inválida.' },
    ]);
  });

  it('recusa na subida um decorador que pede parte da entrada que a rota não declara', () => {
    expect(() => Entrada(rotaSemEntrada, 'corpo')).toThrow(
      'A rota POST /api/teste-sem-entrada não declara entrada.corpo.',
    );
  });
});

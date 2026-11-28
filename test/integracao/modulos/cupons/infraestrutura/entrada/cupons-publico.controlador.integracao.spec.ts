import { Logger, type INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Redis } from 'ioredis';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  cupomValidadoSchema,
  rotaValidarCupom,
} from '../../../../../../src/contratos';
import { CONEXAO_REDIS } from '../../../../../../src/compartilhado/filas/conexao-redis';
import {
  MODELO_CUPONS,
  type DocumentoCupom,
} from '../../../../../../src/modulos/cupons/infraestrutura/saida/cupons.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { clientePainel, erroDa } from '../../../../../apoio/painel-http-teste';

const WHATSAPP = '11987654321';
const BEMVINDO = {
  codigo: 'BemVindo',
  desconto: { tipo: 'valor_fixo', valor: 500 },
  validoAte: null,
  subtotalMinimo: 3000,
  limiteUsos: 10,
  umUsoPorCliente: false,
};

describe('rota pública de validação de cupom (aplicação inteira, contra o MongoDB e o Redis de teste)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let ana: string;
  let beto: string;

  const modelo = () =>
    app.get<Model<DocumentoCupom>>(getModelToken(MODELO_CUPONS), {
      strict: false,
    });

  const validar = (
    slug: string,
    corpo: object = { codigo: 'bemvindo', subtotal: 4000, whatsapp: null },
  ) =>
    request(app.getHttpServer())
      .post(`/api/publico/lojas/${slug}/cupons/validacao`)
      .send(corpo);

  async function criar(token: string, campos: object = {}): Promise<string> {
    const resposta = await painel.chamar('post', '', token, {
      ...BEMVINDO,
      ...campos,
    });
    expect(resposta.status).toBe(201);
    return (resposta.body as { id: string }).id;
  }

  beforeAll(async () => {
    app = await subirAplicacao();
    painel = clientePainel(app, '/api/painel/cupons');
  });

  beforeEach(async () => {
    await painel.limpar(MODELO_CUPONS);
    ana = await painel.cadastrar('ana');
    beto = await painel.cadastrar('beto');
  });

  afterAll(async () => {
    await app.close();
  });

  it('RF18: cupom válido responde 200 com o código e o desconto, e o código é aceito em minúsculas', async () => {
    await criar(ana);

    const resposta = await validar('lanche-ana');

    expect(resposta.status).toBe(200);
    expect(cupomValidadoSchema.parse(resposta.body)).toEqual({
      codigo: 'BEMVINDO',
      desconto: 500,
    });
  });

  it('E5-1: cupom percentual válido devolve o desconto arredondado para baixo', async () => {
    await criar(ana, {
      subtotalMinimo: 0,
      desconto: { tipo: 'percentual', valor: 15 },
    });

    const resposta = await validar('lanche-ana', {
      codigo: 'BEMVINDO',
      subtotal: 3333,
      whatsapp: null,
    });

    expect(cupomValidadoSchema.parse(resposta.body).desconto).toBe(499);
  });

  it('E5-1: cupom percentual abaixo do mínimo continua recusado com o mesmo motivo', async () => {
    await criar(ana, { desconto: { tipo: 'percentual', valor: 15 } });

    const erro = erroDa(
      await validar('lanche-ana', {
        codigo: 'BEMVINDO',
        subtotal: 2000,
        whatsapp: null,
      }),
      422,
      'CUPOM_INVALIDO',
    );

    expect(erro.mensagem).toBe(
      'Este cupom vale para pedidos a partir de R$ 30,00. Faltam R$ 10,00.',
    );
  });

  it('seção 5.2: o desconto não passa do subtotal', async () => {
    await criar(ana, { subtotalMinimo: 0 });

    const resposta = await validar('lanche-ana', {
      codigo: 'BEMVINDO',
      subtotal: 300,
      whatsapp: WHATSAPP,
    });

    expect(cupomValidadoSchema.parse(resposta.body).desconto).toBe(300);
  });

  describe.each([
    [
      'vencido',
      { validoAte: '2020-01-01' },
      'Este cupom venceu em 01/01/2020.',
    ],
    ['inativo', null, 'Este cupom não está disponível.'],
    ['esgotado', { limiteUsos: 2 }, 'Este cupom esgotou.'],
    [
      'abaixo do mínimo',
      { subtotalMinimo: 5000 },
      'Este cupom vale para pedidos a partir de R$ 50,00. Faltam R$ 10,00.',
    ],
  ])('RF18: cupom %s', (nome, campos, mensagem) => {
    it('responde 422 CUPOM_INVALIDO com o motivo na mensagem e no campo codigo', async () => {
      const id = await criar(ana, campos ?? {});
      if (nome === 'inativo') {
        await painel.chamar('patch', `/${id}/ativo`, ana, { ativo: false });
      }
      if (nome === 'esgotado') {
        await modelo().updateOne({ _id: id }, { usosRealizados: 2 });
      }

      const erro = erroDa(await validar('lanche-ana'), 422, 'CUPOM_INVALIDO');

      expect(erro.mensagem).toBe(mensagem);
      expect(erro.detalhes).toEqual([{ campo: 'codigo', mensagem }]);
    });
  });

  it('RNF14: o código de um cupom da loja A, validado pelo slug da loja B, não é encontrado', async () => {
    await criar(ana);

    const erro = erroDa(await validar('lanche-beto'), 422, 'CUPOM_INVALIDO');

    expect(erro.mensagem).toBe('Cupom não encontrado.');
    expect(beto).toBeDefined();
  });

  it('slug sem loja responde 404 LOJA_NAO_ENCONTRADA', async () => {
    erroDa(await validar('lanche-ninguem'), 404, 'LOJA_NAO_ENCONTRADA');
  });

  it('corpo fora do esquema responde 400 VALIDACAO', async () => {
    erroDa(
      await validar('lanche-ana', { codigo: 'x', subtotal: 0, whatsapp: null }),
      400,
      'VALIDACAO',
    );
  });

  it('a validação não reserva uso: usosRealizados não muda', async () => {
    const id = await criar(ana);

    await validar('lanche-ana');
    await validar('lanche-ana');

    expect((await modelo().findById(id))?.usosRealizados).toBe(0);
  });

  it('RNF13: nenhum WhatsApp vai para o log', async () => {
    const registros: string[] = [];
    const espioes = (['log', 'warn', 'error', 'debug'] as const).map((nivel) =>
      jest
        .spyOn(Logger.prototype, nivel)
        .mockImplementation((...partes: unknown[]) => {
          registros.push(JSON.stringify(partes));
        }),
    );
    const saida = jest
      .spyOn(console, 'log')
      .mockImplementation((...partes: unknown[]) => {
        registros.push(JSON.stringify(partes));
      });
    try {
      await criar(ana);
      await validar('lanche-ana', {
        codigo: 'BEMVINDO',
        subtotal: 4000,
        whatsapp: WHATSAPP,
      });
      await validar('lanche-ana', {
        codigo: 'NAOEXISTE',
        subtotal: 4000,
        whatsapp: WHATSAPP,
      });
    } finally {
      espioes.forEach((espiao) => espiao.mockRestore());
      saida.mockRestore();
    }

    expect(registros.join('\n')).not.toContain(WHATSAPP);
  });

  it('RNF08: a 11ª chamada no minuto, do mesmo IP, responde 429 LIMITE_REQUISICOES', async () => {
    for (let i = 0; i < 10; i += 1) {
      expect((await validar('lanche-ninguem')).status).toBe(404);
    }

    erroDa(await validar('lanche-ana'), 429, 'LIMITE_REQUISICOES');
    expect(rotaValidarCupom.erros).toContain('LIMITE_REQUISICOES');
  });
});

describe('validação de cupom com o Redis fora do ar (RNF08, falha aberta)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    app = await subirAplicacao();
    app.get<Redis>(CONEXAO_REDIS).disconnect();
  });

  afterAll(async () => {
    await app.close();
  });

  it('a requisição passa: 11 chamadas seguidas seguem respondendo 404, sem 429', async () => {
    for (let i = 0; i < 11; i += 1) {
      const resposta = await request(app.getHttpServer())
        .post('/api/publico/lojas/lanche-ninguem/cupons/validacao')
        .send({ codigo: 'NAOEXISTE', subtotal: 100, whatsapp: null });
      expect(resposta.status).toBe(404);
    }
  });
});

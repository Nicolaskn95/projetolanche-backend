import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';

import {
  cupomSchema,
  listaCuponsSchema,
  type Cupom,
} from '../../../../../../src/contratos';
import { MODELO_CUPONS } from '../../../../../../src/modulos/cupons/infraestrutura/saida/cupons.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import {
  clientePainel,
  erroDa,
  INEXISTENTE,
  tokenSuperAdmin,
  type Metodo,
} from '../../../../../apoio/painel-http-teste';

const BEMVINDO = {
  codigo: 'bemvindo',
  desconto: { tipo: 'valor_fixo', valor: 500 },
  validoAte: '2026-12-31',
  subtotalMinimo: 3000,
  limiteUsos: 10,
  umUsoPorCliente: true,
};

describe('rotas de cupons do painel (aplicação inteira, contra o MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let ana: string;
  let beto: string;

  const chamar: ReturnType<typeof clientePainel>['chamar'] = (...argumentos) =>
    painel.chamar(...argumentos);

  async function criar(
    token: string,
    corpo: object = BEMVINDO,
  ): Promise<Cupom> {
    const resposta = await chamar('post', '', token, corpo);
    expect(resposta.status).toBe(201);
    return cupomSchema.parse(resposta.body);
  }

  async function listar(token: string): Promise<Cupom[]> {
    const resposta = await chamar('get', '', token);
    expect(resposta.status).toBe(200);
    return listaCuponsSchema.parse(resposta.body).cupons;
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

  describe('acesso, nas cinco rotas', () => {
    const rotas: [Metodo, string][] = [
      ['get', ''],
      ['post', ''],
      ['put', `/${INEXISTENTE}`],
      ['patch', `/${INEXISTENTE}/ativo`],
      ['delete', `/${INEXISTENTE}`],
    ];

    it.each(rotas)(
      '%s %s responde 401 NAO_AUTENTICADO sem token de acesso',
      async (metodo, caminho) => {
        erroDa(await chamar(metodo, caminho), 401, 'NAO_AUTENTICADO');
      },
    );

    it.each(rotas)(
      '%s %s responde 403 ACESSO_NEGADO para o Super Admin',
      async (metodo, caminho) => {
        erroDa(
          await chamar(metodo, caminho, tokenSuperAdmin()),
          403,
          'ACESSO_NEGADO',
        );
      },
    );
  });

  describe('GET /api/painel/cupons', () => {
    it('loja nova: lista vazia', async () => {
      expect(await listar(ana)).toEqual([]);
    });

    it('ativos e inativos na ordem de cadastro, sem os de outra loja (RNF14)', async () => {
      const primeiro = await criar(ana, { ...BEMVINDO, codigo: 'ZZZ' });
      const segundo = await criar(ana, { ...BEMVINDO, codigo: 'AAA' });
      await criar(beto);
      const inativo = await chamar('patch', `/${primeiro.id}/ativo`, ana, {
        ativo: false,
      });

      expect(await listar(ana)).toEqual([inativo.body, segundo]);
      expect(await listar(beto)).toHaveLength(1);
    });
  });

  describe('POST /api/painel/cupons', () => {
    it('RF27: responde 201 ativo, com zero usos e o código em maiúsculas', async () => {
      expect(await criar(ana)).toEqual({
        id: expect.any(String) as string,
        ...BEMVINDO,
        codigo: 'BEMVINDO',
        usosRealizados: 0,
        ativo: true,
      });
    });

    it('E5-1: cria, lista e troca o cupom percentual de e para valor fixo', async () => {
      const percentual = { tipo: 'percentual', valor: 15 };
      const criado = await criar(ana, { ...BEMVINDO, desconto: percentual });

      expect(criado).toMatchObject({ desconto: percentual });
      expect(await listar(ana)).toEqual([criado]);

      const fixo = { tipo: 'valor_fixo', valor: 700 };
      const editado = await chamar('put', `/${criado.id}`, ana, {
        ...BEMVINDO,
        desconto: fixo,
      });
      expect(editado.body).toMatchObject({ desconto: fixo });

      const volta = await chamar('put', `/${criado.id}`, ana, {
        ...BEMVINDO,
        desconto: percentual,
      });
      expect(volta.body).toMatchObject({ desconto: percentual });
      expect(await listar(beto)).toEqual([]);
    });

    it('aceita sem validade nem limite e sem mínimo', async () => {
      const criado = await criar(ana, {
        ...BEMVINDO,
        validoAte: null,
        limiteUsos: null,
        subtotalMinimo: 0,
      });

      expect(criado).toMatchObject({
        validoAte: null,
        limiteUsos: null,
        subtotalMinimo: 0,
      });
    });

    it('seção 5.5: "bemvindo" e "BEMVINDO" são o mesmo código: 409 CUPOM_CODIGO_DUPLICADO no campo codigo', async () => {
      await criar(ana);

      const erro = erroDa(
        await chamar('post', '', ana, { ...BEMVINDO, codigo: 'BEMVINDO' }),
        409,
        'CUPOM_CODIGO_DUPLICADO',
      );

      expect(erro.detalhes.map((d) => d.campo)).toEqual(['codigo']);
      expect(await listar(ana)).toHaveLength(1);
    });

    it('RNF14: o mesmo código pode existir nas duas lojas', async () => {
      await criar(ana);
      await criar(beto);
    });

    it.each([
      ['código curto', { ...BEMVINDO, codigo: 'ab' }, 'codigo'],
      ['código com acento', { ...BEMVINDO, codigo: 'promoção' }, 'codigo'],
      ['código com espaço', { ...BEMVINDO, codigo: 'ab cd' }, 'codigo'],
      [
        'percentual 0',
        { ...BEMVINDO, desconto: { tipo: 'percentual', valor: 0 } },
        'desconto.valor',
      ],
      [
        'percentual 101',
        { ...BEMVINDO, desconto: { tipo: 'percentual', valor: 101 } },
        'desconto.valor',
      ],
      [
        'percentual 12,5',
        { ...BEMVINDO, desconto: { tipo: 'percentual', valor: 12.5 } },
        'desconto.valor',
      ],
      [
        'valor 0',
        { ...BEMVINDO, desconto: { tipo: 'valor_fixo', valor: 0 } },
        'desconto.valor',
      ],
      [
        'data fora do formato',
        { ...BEMVINDO, validoAte: '31/12/2026' },
        'validoAte',
      ],
      ['limite 0', { ...BEMVINDO, limiteUsos: 0 }, 'limiteUsos'],
      [
        'limite acima do teto',
        { ...BEMVINDO, limiteUsos: 100_001 },
        'limiteUsos',
      ],
      ['sem campos', {}, 'codigo'],
    ])('responde 400 VALIDACAO com %s', async (_caso, corpo, campo) => {
      const erro = erroDa(
        await chamar('post', '', ana, corpo),
        400,
        'VALIDACAO',
      );

      expect(erro.detalhes.map((d) => d.campo)).toContain(campo);
      expect(await listar(ana)).toEqual([]);
    });
  });

  describe('PUT /api/painel/cupons/:cupomId', () => {
    const NOVOS = {
      ...BEMVINDO,
      desconto: { tipo: 'valor_fixo', valor: 900 },
      limiteUsos: null,
    };

    it.each([true, false])(
      'RF27: responde 200 com os campos novos e mantém ativo=%s e os usos',
      async (ativo) => {
        const { id } = await criar(ana);
        await chamar('patch', `/${id}/ativo`, ana, { ativo });

        const resposta = await chamar('put', `/${id}`, ana, NOVOS);

        expect(resposta.status).toBe(200);
        const esperado = {
          id,
          ...NOVOS,
          codigo: 'BEMVINDO',
          usosRealizados: 0,
          ativo,
        };
        expect(cupomSchema.parse(resposta.body)).toEqual(esperado);
        expect(await listar(ana)).toEqual([esperado]);
      },
    );

    it('editar mantendo o próprio código é aceito', async () => {
      const { id } = await criar(ana);

      expect((await chamar('put', `/${id}`, ana, BEMVINDO)).status).toBe(200);
    });

    it('seção 5.5: editar para o código de outro cupom da loja: 409 CUPOM_CODIGO_DUPLICADO, sem mudar nada', async () => {
      await criar(ana);
      const outro = await criar(ana, { ...BEMVINDO, codigo: 'OUTRO' });

      const erro = erroDa(
        await chamar('put', `/${outro.id}`, ana, {
          ...BEMVINDO,
          codigo: 'bemVindo',
        }),
        409,
        'CUPOM_CODIGO_DUPLICADO',
      );

      expect(erro.detalhes.map((d) => d.campo)).toEqual(['codigo']);
      expect((await listar(ana))[1]).toEqual(outro);
    });

    it('responde 400 VALIDACAO com corpo fora do contrato e com id fora do formato', async () => {
      const { id } = await criar(ana);

      const corpo = erroDa(
        await chamar('put', `/${id}`, ana, { ...BEMVINDO, limiteUsos: 0 }),
        400,
        'VALIDACAO',
      );
      expect(corpo.detalhes.map((d) => d.campo)).toContain('limiteUsos');
      const idRuim = erroDa(
        await chamar('put', '/123', ana, BEMVINDO),
        400,
        'VALIDACAO',
      );
      expect(idRuim.detalhes.map((d) => d.campo)).toEqual(['cupomId']);
    });

    it('RNF14: cupom de outra loja ou inexistente: 404 CUPOM_NAO_ENCONTRADO, sem alterar nada', async () => {
      const deAna = await criar(ana);

      for (const id of [deAna.id, INEXISTENTE]) {
        erroDa(
          await chamar('put', `/${id}`, beto, NOVOS),
          404,
          'CUPOM_NAO_ENCONTRADO',
        );
      }
      expect(await listar(ana)).toEqual([deAna]);
      expect(await listar(beto)).toEqual([]);
    });
  });

  describe('PATCH /api/painel/cupons/:cupomId/ativo', () => {
    it('desativa e reativa; repetir o mesmo valor responde 200', async () => {
      const criado = await criar(ana);

      for (const ativo of [false, false, true, true]) {
        const resposta = await chamar('patch', `/${criado.id}/ativo`, ana, {
          ativo,
        });
        expect(resposta.status).toBe(200);
        expect(cupomSchema.parse(resposta.body)).toEqual({ ...criado, ativo });
      }
    });

    it('responde 400 VALIDACAO com ativo ausente', async () => {
      const { id } = await criar(ana);

      const erro = erroDa(
        await chamar('patch', `/${id}/ativo`, ana, {}),
        400,
        'VALIDACAO',
      );

      expect(erro.detalhes.map((d) => d.campo)).toEqual(['ativo']);
    });

    it('RNF14: cupom de outra loja ou inexistente: 404 CUPOM_NAO_ENCONTRADO, sem alterar nada', async () => {
      const deAna = await criar(ana);

      for (const id of [deAna.id, INEXISTENTE]) {
        erroDa(
          await chamar('patch', `/${id}/ativo`, beto, { ativo: false }),
          404,
          'CUPOM_NAO_ENCONTRADO',
        );
      }
      expect(await listar(ana)).toEqual([deAna]);
    });
  });

  describe('DELETE /api/painel/cupons/:cupomId', () => {
    it('RF27: responde 204 e o cupom some da lista', async () => {
      const { id } = await criar(ana);
      await criar(ana, { ...BEMVINDO, codigo: 'OUTRO' });

      const resposta = await chamar('delete', `/${id}`, ana);

      expect(resposta.status).toBe(204);
      expect((await listar(ana)).map((c) => c.codigo)).toEqual(['OUTRO']);
    });

    it('excluir de novo responde 404 CUPOM_NAO_ENCONTRADO', async () => {
      const { id } = await criar(ana);
      await chamar('delete', `/${id}`, ana);

      erroDa(
        await chamar('delete', `/${id}`, ana),
        404,
        'CUPOM_NAO_ENCONTRADO',
      );
    });

    it('responde 400 VALIDACAO com id fora do formato', async () => {
      erroDa(await chamar('delete', '/123', ana), 400, 'VALIDACAO');
    });

    it('RNF14: cupom de outra loja ou inexistente: 404 CUPOM_NAO_ENCONTRADO, sem excluir nada', async () => {
      const deAna = await criar(ana);

      for (const id of [deAna.id, INEXISTENTE]) {
        erroDa(
          await chamar('delete', `/${id}`, beto),
          404,
          'CUPOM_NAO_ENCONTRADO',
        );
      }
      expect(await listar(ana)).toEqual([deAna]);
    });
  });
});

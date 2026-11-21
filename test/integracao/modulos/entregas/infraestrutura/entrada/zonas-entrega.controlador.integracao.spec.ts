import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';

import {
  listaZonasEntregaSchema,
  zonaEntregaSchema,
  type ZonaEntrega,
} from '../../../../../../src/contratos';
import { MODELO_ZONAS_ENTREGA } from '../../../../../../src/modulos/entregas/infraestrutura/saida/zonas-entrega.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import {
  clientePainel,
  erroDa,
  INEXISTENTE,
  tokenSuperAdmin,
  type Metodo,
} from '../../../../../apoio/painel-http-teste';

const SAO_JOSE = { cidade: 'Santos', bairro: 'São José', taxa: 500 };

describe('rotas de zonas de entrega do painel (aplicação inteira, contra o MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let ana: string;
  let beto: string;

  const chamar: ReturnType<typeof clientePainel>['chamar'] = (...argumentos) =>
    painel.chamar(...argumentos);

  async function criar(token: string, corpo: object): Promise<ZonaEntrega> {
    const resposta = await chamar('post', '', token, corpo);
    expect(resposta.status).toBe(201);
    return zonaEntregaSchema.parse(resposta.body);
  }

  async function listar(token: string): Promise<ZonaEntrega[]> {
    const resposta = await chamar('get', '', token);
    expect(resposta.status).toBe(200);
    return listaZonasEntregaSchema.parse(resposta.body).zonas;
  }

  beforeAll(async () => {
    app = await subirAplicacao();
    painel = clientePainel(app, '/api/painel/zonas-entrega');
  });

  beforeEach(async () => {
    await painel.limpar(MODELO_ZONAS_ENTREGA);
    ana = await painel.cadastrar('ana');
    beto = await painel.cadastrar('beto');
  });

  afterAll(async () => {
    await app.close();
  });

  describe('acesso, nas quatro rotas', () => {
    const rotas: [Metodo, string][] = [
      ['get', ''],
      ['post', ''],
      ['put', `/${INEXISTENTE}`],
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

  describe('GET /api/painel/zonas-entrega', () => {
    it('loja nova: lista vazia', async () => {
      expect(await listar(ana)).toEqual([]);
    });

    it('só as zonas da loja da sessão, por cidade e bairro normalizados', async () => {
      const santosZ = await criar(ana, { ...SAO_JOSE, bairro: 'Zona Leste' });
      const aguas = await criar(ana, { cidade: 'Águas', bairro: 'Z', taxa: 1 });
      const santosB = await criar(ana, { ...SAO_JOSE, bairro: 'boqueirão' });
      await criar(beto, { cidade: 'Aaa', bairro: 'Aaa', taxa: 1 });

      expect(await listar(ana)).toEqual([aguas, santosB, santosZ]);
    });
  });

  describe('POST /api/painel/zonas-entrega', () => {
    it('responde 201 com a zona como digitada, sem espaços nas pontas', async () => {
      expect(
        await criar(ana, {
          cidade: '  Santos ',
          bairro: ' São José ',
          taxa: 500,
        }),
      ).toEqual({ id: expect.any(String) as string, ...SAO_JOSE });
    });

    it('aceita taxa zero (RF11)', async () => {
      expect(await criar(ana, { ...SAO_JOSE, taxa: 0 })).toMatchObject({
        taxa: 0,
      });
    });

    it('responde 409 ZONA_ENTREGA_DUPLICADA para o mesmo lugar normalizado na loja', async () => {
      await criar(ana, SAO_JOSE);

      erroDa(
        await chamar('post', '', ana, {
          cidade: 'SANTOS',
          bairro: ' sao  jose ',
          taxa: 100,
        }),
        409,
        'ZONA_ENTREGA_DUPLICADA',
      );
      expect(await listar(ana)).toHaveLength(1);
    });

    it('o mesmo bairro em outra cidade, ou em outra loja, não é duplicado', async () => {
      await criar(ana, SAO_JOSE);

      await criar(ana, { ...SAO_JOSE, cidade: 'Guarujá' });
      await criar(beto, SAO_JOSE);

      expect(await listar(ana)).toHaveLength(2);
    });

    it.each([
      ['cidade vazia', { ...SAO_JOSE, cidade: '   ' }, 'cidade'],
      [
        'bairro longo demais',
        { ...SAO_JOSE, bairro: 'x'.repeat(81) },
        'bairro',
      ],
      ['taxa negativa', { ...SAO_JOSE, taxa: -1 }, 'taxa'],
      ['taxa fracionada', { ...SAO_JOSE, taxa: 4.5 }, 'taxa'],
    ])('responde 400 VALIDACAO com %s', async (_caso, corpo, campo) => {
      const erro = erroDa(
        await chamar('post', '', ana, corpo),
        400,
        'VALIDACAO',
      );
      expect(erro.detalhes.map((d) => d.campo)).toEqual([campo]);
      expect(await listar(ana)).toEqual([]);
    });
  });

  describe('PUT /api/painel/zonas-entrega/:zonaId', () => {
    it('responde 200 com a zona substituída', async () => {
      const zona = await criar(ana, SAO_JOSE);
      const corpo = { cidade: 'Guarujá', bairro: 'Enseada', taxa: 0 };

      const resposta = await chamar('put', `/${zona.id}`, ana, corpo);

      expect(resposta.status).toBe(200);
      expect(zonaEntregaSchema.parse(resposta.body)).toEqual({
        id: zona.id,
        ...corpo,
      });
      expect(await listar(ana)).toEqual([{ id: zona.id, ...corpo }]);
    });

    it('mantendo o próprio nome, só com outra grafia ou taxa, responde 200', async () => {
      const zona = await criar(ana, SAO_JOSE);
      const corpo = { cidade: 'santos', bairro: 'SAO JOSE', taxa: 800 };

      const resposta = await chamar('put', `/${zona.id}`, ana, corpo);

      expect(resposta.status).toBe(200);
      expect(resposta.body).toEqual({ id: zona.id, ...corpo });
    });

    it('colidindo com outra zona da loja responde 409 ZONA_ENTREGA_DUPLICADA, sem mudar nada', async () => {
      await criar(ana, SAO_JOSE);
      const centro = await criar(ana, { ...SAO_JOSE, bairro: 'Centro' });

      erroDa(
        await chamar('put', `/${centro.id}`, ana, {
          cidade: ' SANTOS ',
          bairro: ' sao  jose ',
          taxa: 1,
        }),
        409,
        'ZONA_ENTREGA_DUPLICADA',
      );
      expect(await listar(ana)).toContainEqual(centro);
    });

    it('responde 400 VALIDACAO com id fora do formato', async () => {
      const erro = erroDa(
        await chamar('put', '/123', ana, SAO_JOSE),
        400,
        'VALIDACAO',
      );
      expect(erro.detalhes.map(({ campo }) => campo)).toEqual(['zonaId']);
    });
  });

  describe('DELETE /api/painel/zonas-entrega/:zonaId', () => {
    it('responde 204 sem corpo e a zona some da lista', async () => {
      const zona = await criar(ana, SAO_JOSE);

      const resposta = await chamar('delete', `/${zona.id}`, ana);

      expect(resposta.status).toBe(204);
      expect(resposta.text).toBe('');
      expect(await listar(ana)).toEqual([]);
    });

    it('responde 400 VALIDACAO com id fora do formato', async () => {
      erroDa(await chamar('delete', '/xyz', ana), 400, 'VALIDACAO');
    });
  });

  describe('zona de outra loja ou inexistente: 404 ZONA_ENTREGA_NAO_ENCONTRADA, sem alterar nada (RNF14)', () => {
    it.each([
      ['PUT', 'put' as const, SAO_JOSE],
      ['DELETE', 'delete' as const, undefined],
    ])('%s', async (_nome, metodo, corpo) => {
      const deBeto = await criar(beto, SAO_JOSE);

      for (const id of [deBeto.id, INEXISTENTE]) {
        erroDa(
          await chamar(metodo, `/${id}`, ana, corpo),
          404,
          'ZONA_ENTREGA_NAO_ENCONTRADA',
        );
      }
      expect(await listar(beto)).toEqual([deBeto]);
    });
  });
});

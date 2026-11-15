import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';

import {
  categoriaSchema,
  type Categoria,
} from '../../../../../../src/contratos';
import { MODELO_CATEGORIAS } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/categorias.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import {
  clientePainel,
  erroDa,
  INEXISTENTE,
  tokenSuperAdmin,
  type Metodo,
} from '../../../../../apoio/painel-http-teste';

describe('rotas de categorias do cardápio do painel (aplicação inteira, contra o MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let ana: string;
  let beto: string;

  const chamar: ReturnType<typeof clientePainel>['chamar'] = (...argumentos) =>
    painel.chamar(...argumentos);
  const cardapio = (token: string) => painel.cardapio(token);

  async function criar(token: string, nome: string): Promise<Categoria> {
    const resposta = await chamar('post', '/categorias', token, { nome });
    expect(resposta.status).toBe(201);
    return categoriaSchema.parse(resposta.body);
  }

  const nomes = async (token: string) =>
    (await cardapio(token)).categorias.map(({ nome }) => nome);

  beforeAll(async () => {
    app = await subirAplicacao();
    painel = clientePainel(app);
  });

  beforeEach(async () => {
    await painel.limpar(MODELO_CATEGORIAS);
    ana = await painel.cadastrar('ana');
    beto = await painel.cadastrar('beto');
  });

  afterAll(async () => {
    await app.close();
  });

  describe('acesso, em todas as seis rotas', () => {
    const rotas: [Metodo, string][] = [
      ['get', ''],
      ['post', '/categorias'],
      ['put', `/categorias/${INEXISTENTE}`],
      ['patch', `/categorias/${INEXISTENTE}/ativa`],
      ['delete', `/categorias/${INEXISTENTE}`],
      ['put', '/ordenacao/categorias'],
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

  describe('GET /api/painel/cardapio', () => {
    it('loja nova: tudo vazio', async () => {
      expect(await cardapio(ana)).toEqual({
        categorias: [],
        produtos: [],
        gruposOpcoes: [],
      });
    });

    it('devolve só as categorias da loja da sessão, ativas e inativas, por ordem', async () => {
      const lanches = await criar(ana, 'Lanches');
      const bebidas = await criar(ana, 'Bebidas');
      await criar(beto, 'Pizzas');
      await chamar('patch', `/categorias/${lanches.id}/ativa`, ana, {
        ativa: false,
      }).expect(200);

      expect(await cardapio(ana)).toEqual({
        categorias: [{ ...lanches, ativa: false }, bebidas],
        produtos: [],
        gruposOpcoes: [],
      });
    });
  });

  describe('POST /api/painel/cardapio/categorias', () => {
    it('responde 201 com a categoria ativa, no fim da lista, e nome sem espaços nas pontas', async () => {
      await criar(ana, 'Lanches');

      expect(await criar(ana, '  Bebidas  ')).toEqual({
        id: expect.any(String) as string,
        nome: 'Bebidas',
        ordem: 1,
        ativa: true,
      });
    });

    it('responde 400 VALIDACAO com nome vazio ou longo demais', async () => {
      const vazio = erroDa(
        await chamar('post', '/categorias', ana, { nome: '   ' }),
        400,
        'VALIDACAO',
      );
      expect(vazio.detalhes).toEqual([
        { campo: 'nome', mensagem: 'Informe o nome da categoria.' },
      ]);
      erroDa(
        await chamar('post', '/categorias', ana, { nome: 'x'.repeat(61) }),
        400,
        'VALIDACAO',
      );
      expect(await nomes(ana)).toEqual([]);
    });
  });

  describe('PUT /api/painel/cardapio/categorias/:categoriaId', () => {
    it('responde 200 com a categoria renomeada', async () => {
      const lanches = await criar(ana, 'Lanches');

      const resposta = await chamar('put', `/categorias/${lanches.id}`, ana, {
        nome: 'Hambúrgueres',
      }).expect(200);

      expect(categoriaSchema.parse(resposta.body)).toEqual({
        ...lanches,
        nome: 'Hambúrgueres',
      });
    });

    it('responde 400 VALIDACAO com id fora do formato ou nome vazio', async () => {
      const lanches = await criar(ana, 'Lanches');

      const id = erroDa(
        await chamar('put', '/categorias/123', ana, { nome: 'X' }),
        400,
        'VALIDACAO',
      );
      expect(id.detalhes.map(({ campo }) => campo)).toEqual(['categoriaId']);
      erroDa(
        await chamar('put', `/categorias/${lanches.id}`, ana, { nome: '' }),
        400,
        'VALIDACAO',
      );
    });
  });

  describe('PATCH /api/painel/cardapio/categorias/:categoriaId/ativa', () => {
    it('pausa e reativa a categoria', async () => {
      const lanches = await criar(ana, 'Lanches');

      const pausada = await chamar(
        'patch',
        `/categorias/${lanches.id}/ativa`,
        ana,
        { ativa: false },
      ).expect(200);
      expect(categoriaSchema.parse(pausada.body)).toEqual({
        ...lanches,
        ativa: false,
      });
      const ativa = await chamar(
        'patch',
        `/categorias/${lanches.id}/ativa`,
        ana,
        { ativa: true },
      ).expect(200);
      expect(categoriaSchema.parse(ativa.body)).toEqual(lanches);
    });

    it('responde 400 VALIDACAO sem o booleano', async () => {
      const lanches = await criar(ana, 'Lanches');

      erroDa(
        await chamar('patch', `/categorias/${lanches.id}/ativa`, ana, {
          ativa: 'nao',
        }),
        400,
        'VALIDACAO',
      );
    });
  });

  describe('DELETE /api/painel/cardapio/categorias/:categoriaId', () => {
    it('responde 204 sem corpo e a categoria some do cardápio', async () => {
      const lanches = await criar(ana, 'Lanches');
      await criar(ana, 'Bebidas');

      const resposta = await chamar('delete', `/categorias/${lanches.id}`, ana);

      expect(resposta.status).toBe(204);
      expect(resposta.text).toBe('');
      expect(await nomes(ana)).toEqual(['Bebidas']);
    });

    it('responde 400 VALIDACAO com id fora do formato', async () => {
      erroDa(await chamar('delete', '/categorias/xyz', ana), 400, 'VALIDACAO');
    });
  });

  describe('categoria de outra loja ou inexistente: 404 CATEGORIA_NAO_ENCONTRADA, sem alterar nada', () => {
    const casos: [string, Metodo, (id: string) => string, object?][] = [
      ['PUT', 'put', (id) => `/categorias/${id}`, { nome: 'Invadida' }],
      ['PATCH', 'patch', (id) => `/categorias/${id}/ativa`, { ativa: false }],
      ['DELETE', 'delete', (id) => `/categorias/${id}`, undefined],
    ];

    it.each(casos)('%s', async (_nome, metodo, caminho, corpo) => {
      const pizzas = await criar(beto, 'Pizzas');

      for (const id of [pizzas.id, INEXISTENTE]) {
        const erro = erroDa(
          await chamar(metodo, caminho(id), ana, corpo),
          404,
          'CATEGORIA_NAO_ENCONTRADA',
        );
        expect(erro).toEqual({
          codigo: 'CATEGORIA_NAO_ENCONTRADA',
          mensagem: 'Categoria não encontrada.',
          detalhes: [],
        });
      }
      expect((await cardapio(beto)).categorias).toEqual([pizzas]);
    });
  });

  describe('PUT /api/painel/cardapio/ordenacao/categorias', () => {
    it('com a lista exata, responde 204 e regrava a ordem de 0 em diante', async () => {
      const a = await criar(ana, 'A');
      const b = await criar(ana, 'B');
      const c = await criar(ana, 'C');
      await chamar('delete', `/categorias/${b.id}`, ana).expect(204);
      const d = await criar(ana, 'D');

      const resposta = await chamar('put', '/ordenacao/categorias', ana, {
        ids: [d.id, a.id, c.id],
      });

      expect(resposta.status).toBe(204);
      expect(resposta.text).toBe('');
      expect((await cardapio(ana)).categorias).toEqual([
        { ...d, ordem: 0 },
        { ...a, ordem: 1 },
        { ...c, ordem: 2 },
      ]);
    });

    it('responde 422 ORDEM_INVALIDA com item faltando, sobrando ou de outra loja, sem regravar nada', async () => {
      const a = await criar(ana, 'A');
      const b = await criar(ana, 'B');
      const pizzas = await criar(beto, 'Pizzas');

      for (const ids of [
        [b.id],
        [b.id, a.id, INEXISTENTE],
        [b.id, pizzas.id],
      ]) {
        const erro = erroDa(
          await chamar('put', '/ordenacao/categorias', ana, { ids }),
          422,
          'ORDEM_INVALIDA',
        );
        expect(erro.detalhes).toEqual([]);
      }
      expect((await cardapio(ana)).categorias).toEqual([a, b]);
      expect((await cardapio(beto)).categorias).toEqual([pizzas]);
    });

    it('responde 400 VALIDACAO com lista vazia ou item repetido', async () => {
      const a = await criar(ana, 'A');

      for (const ids of [[], [a.id, a.id]]) {
        erroDa(
          await chamar('put', '/ordenacao/categorias', ana, { ids }),
          400,
          'VALIDACAO',
        );
      }
    });
  });
});

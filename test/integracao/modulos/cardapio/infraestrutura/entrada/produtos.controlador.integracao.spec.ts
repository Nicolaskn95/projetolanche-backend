import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';

import {
  categoriaSchema,
  grupoOpcoesSchema,
  produtoSchema,
  type Produto,
  type SalvarProdutoEntrada,
} from '../../../../../../src/contratos';
import { MODELO_CATEGORIAS } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/categorias.esquema';
import { MODELO_GRUPOS_OPCOES } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/grupos-opcoes.esquema';
import { MODELO_PRODUTOS } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/produtos.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import {
  clientePainel,
  erroDa,
  INEXISTENTE,
  tokenSuperAdmin,
  type Metodo,
} from '../../../../../apoio/painel-http-teste';

describe('rotas de produtos do cardápio do painel (aplicação inteira, contra o MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let ana: string;
  let beto: string;
  let lanches: string;
  let bebidas: string;
  let adicionais: string;
  let molhos: string;
  let pizzasDeBeto: string;
  let bordasDeBeto: string;

  const chamar: ReturnType<typeof clientePainel>['chamar'] = (...argumentos) =>
    painel.chamar(...argumentos);
  const cardapio = (token: string) => painel.cardapio(token);

  async function categoria(token: string, nome: string): Promise<string> {
    const resposta = await chamar('post', '/categorias', token, { nome });
    expect(resposta.status).toBe(201);
    return categoriaSchema.parse(resposta.body).id;
  }

  async function grupo(token: string, nome: string): Promise<string> {
    const resposta = await chamar('post', '/grupos-opcoes', token, {
      nome,
      minimo: 0,
      maximo: 1,
      opcoes: [{ nome: 'Única', precoAdicional: 0, esgotada: false }],
    });
    expect(resposta.status).toBe(201);
    return grupoOpcoesSchema.parse(resposta.body).id;
  }

  const entrada = (
    extra: Partial<SalvarProdutoEntrada> = {},
  ): SalvarProdutoEntrada => ({
    categoriaId: lanches,
    nome: 'X-Burger',
    descricao: 'Pão, carne e queijo',
    preco: 2500,
    gruposOpcoesIds: [molhos, adicionais],
    ...extra,
  });

  async function criar(
    token = ana,
    corpo: SalvarProdutoEntrada = entrada(),
  ): Promise<Produto> {
    const resposta = await chamar('post', '/produtos', token, corpo);
    expect(resposta.status).toBe(201);
    return produtoSchema.parse(resposta.body);
  }

  const deBeto = () =>
    criar(beto, entrada({ categoriaId: pizzasDeBeto, gruposOpcoesIds: [] }));

  beforeAll(async () => {
    app = await subirAplicacao();
    painel = clientePainel(app);
  });

  beforeEach(async () => {
    await painel.limpar(
      MODELO_CATEGORIAS,
      MODELO_GRUPOS_OPCOES,
      MODELO_PRODUTOS,
    );
    ana = await painel.cadastrar('ana');
    beto = await painel.cadastrar('beto');
    lanches = await categoria(ana, 'Lanches');
    bebidas = await categoria(ana, 'Bebidas');
    adicionais = await grupo(ana, 'Adicionais');
    molhos = await grupo(ana, 'Molhos');
    pizzasDeBeto = await categoria(beto, 'Pizzas');
    bordasDeBeto = await grupo(beto, 'Bordas');
  });

  afterAll(async () => {
    await app.close();
  });

  describe('acesso, em todas as cinco rotas', () => {
    const rotas: [Metodo, string][] = [
      ['post', '/produtos'],
      ['put', `/produtos/${INEXISTENTE}`],
      ['patch', `/produtos/${INEXISTENTE}/esgotado`],
      ['delete', `/produtos/${INEXISTENTE}`],
      ['put', `/ordenacao/categorias/${INEXISTENTE}/produtos`],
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

  describe('POST /api/painel/cardapio/produtos', () => {
    it('responde 201 com o produto disponível, sem foto, no fim da categoria, com os grupos na ordem enviada', async () => {
      await criar();

      expect(
        await criar(ana, entrada({ nome: '  X-Salada  ', descricao: '' })),
      ).toEqual({
        id: expect.any(String) as string,
        categoriaId: lanches,
        nome: 'X-Salada',
        descricao: '',
        fotoUrl: null,
        preco: 2500,
        esgotado: false,
        ordem: 1,
        gruposOpcoesIds: [molhos, adicionais],
      });
    });

    it('responde 404 CATEGORIA_NAO_ENCONTRADA ou GRUPO_OPCOES_NAO_ENCONTRADO para referência de outra loja ou inexistente, sem gravar', async () => {
      for (const categoriaId of [pizzasDeBeto, INEXISTENTE]) {
        expect(
          erroDa(
            await chamar('post', '/produtos', ana, entrada({ categoriaId })),
            404,
            'CATEGORIA_NAO_ENCONTRADA',
          ),
        ).toEqual({
          codigo: 'CATEGORIA_NAO_ENCONTRADA',
          mensagem: 'Categoria não encontrada.',
          detalhes: [],
        });
      }
      for (const id of [bordasDeBeto, INEXISTENTE]) {
        erroDa(
          await chamar(
            'post',
            '/produtos',
            ana,
            entrada({ gruposOpcoesIds: [adicionais, id] }),
          ),
          404,
          'GRUPO_OPCOES_NAO_ENCONTRADO',
        );
      }
      expect((await cardapio(ana)).produtos).toEqual([]);
    });

    it('responde 400 VALIDACAO com nome vazio, preço negativo, grupo repetido ou categoria fora do formato', async () => {
      const casos: [Partial<SalvarProdutoEntrada>, string][] = [
        [{ nome: ' ' }, 'nome'],
        [{ preco: -1 }, 'preco'],
        [{ gruposOpcoesIds: [molhos, molhos] }, 'gruposOpcoesIds'],
        [{ categoriaId: '123' }, 'categoriaId'],
      ];
      for (const [extra, campo] of casos) {
        const erro = erroDa(
          await chamar('post', '/produtos', ana, entrada(extra)),
          400,
          'VALIDACAO',
        );
        expect(erro.detalhes.map((d) => d.campo)).toEqual([campo]);
      }
      expect((await cardapio(ana)).produtos).toEqual([]);
    });
  });

  describe('PUT /api/painel/cardapio/produtos/:produtoId', () => {
    it('responde 200 com os dados substituídos, mantendo esgotado e a posição na mesma categoria', async () => {
      const criado = await criar();
      await chamar('patch', `/produtos/${criado.id}/esgotado`, ana, {
        esgotado: true,
      }).expect(200);

      const resposta = await chamar(
        'put',
        `/produtos/${criado.id}`,
        ana,
        entrada({ nome: 'X-Tudo', preco: 3200, gruposOpcoesIds: [adicionais] }),
      ).expect(200);

      expect(produtoSchema.parse(resposta.body)).toEqual({
        ...criado,
        nome: 'X-Tudo',
        preco: 3200,
        gruposOpcoesIds: [adicionais],
        esgotado: true,
      });
    });

    it('ao mudar de categoria, o produto vai para o fim da nova', async () => {
      await criar(ana, entrada({ categoriaId: bebidas }));
      const criado = await criar();

      const resposta = await chamar(
        'put',
        `/produtos/${criado.id}`,
        ana,
        entrada({ categoriaId: bebidas }),
      ).expect(200);

      expect(produtoSchema.parse(resposta.body)).toMatchObject({
        categoriaId: bebidas,
        ordem: 1,
      });
    });

    it('responde 404 com categoria ou grupo de outra loja, sem alterar', async () => {
      const criado = await criar();

      erroDa(
        await chamar(
          'put',
          `/produtos/${criado.id}`,
          ana,
          entrada({ categoriaId: pizzasDeBeto }),
        ),
        404,
        'CATEGORIA_NAO_ENCONTRADA',
      );
      erroDa(
        await chamar(
          'put',
          `/produtos/${criado.id}`,
          ana,
          entrada({ gruposOpcoesIds: [bordasDeBeto] }),
        ),
        404,
        'GRUPO_OPCOES_NAO_ENCONTRADO',
      );
      expect((await cardapio(ana)).produtos).toEqual([criado]);
    });
  });

  describe('PATCH /api/painel/cardapio/produtos/:produtoId/esgotado', () => {
    it('marca e desmarca o produto e devolve o produto inteiro', async () => {
      const criado = await criar();

      const esgotado = await chamar(
        'patch',
        `/produtos/${criado.id}/esgotado`,
        ana,
        { esgotado: true },
      ).expect(200);
      expect(produtoSchema.parse(esgotado.body)).toEqual({
        ...criado,
        esgotado: true,
      });
      const disponivel = await chamar(
        'patch',
        `/produtos/${criado.id}/esgotado`,
        ana,
        { esgotado: false },
      ).expect(200);
      expect(produtoSchema.parse(disponivel.body)).toEqual(criado);
    });

    it('responde 400 VALIDACAO sem o booleano', async () => {
      const criado = await criar();

      erroDa(
        await chamar('patch', `/produtos/${criado.id}/esgotado`, ana, {
          esgotado: 'sim',
        }),
        400,
        'VALIDACAO',
      );
    });
  });

  describe('DELETE /api/painel/cardapio/produtos/:produtoId', () => {
    it('responde 204 sem corpo e o produto some do cardápio', async () => {
      const criado = await criar();
      const mantido = await criar(ana, entrada({ nome: 'X-Salada' }));

      const resposta = await chamar('delete', `/produtos/${criado.id}`, ana);

      expect(resposta.status).toBe(204);
      expect(resposta.text).toBe('');
      expect((await cardapio(ana)).produtos).toEqual([mantido]);
    });
  });

  describe('produto de outra loja ou inexistente: 404 PRODUTO_NAO_ENCONTRADO, sem alterar nada', () => {
    const casos: [string, Metodo, (id: string) => string, (() => object)?][] = [
      ['PUT', 'put', (id) => `/produtos/${id}`, () => entrada()],
      [
        'PATCH',
        'patch',
        (id) => `/produtos/${id}/esgotado`,
        () => ({ esgotado: true }),
      ],
      ['DELETE', 'delete', (id) => `/produtos/${id}`, undefined],
    ];

    it.each(casos)('%s', async (_nome, metodo, caminho, corpo) => {
      const doBeto = await deBeto();

      for (const id of [doBeto.id, INEXISTENTE]) {
        expect(
          erroDa(
            await chamar(metodo, caminho(id), ana, corpo?.()),
            404,
            'PRODUTO_NAO_ENCONTRADO',
          ),
        ).toEqual({
          codigo: 'PRODUTO_NAO_ENCONTRADO',
          mensagem: 'Produto não encontrado.',
          detalhes: [],
        });
      }
      expect((await cardapio(beto)).produtos).toEqual([doBeto]);
    });

    it('id fora do formato responde 400 VALIDACAO no campo produtoId', async () => {
      const erro = erroDa(
        await chamar('delete', '/produtos/xyz', ana),
        400,
        'VALIDACAO',
      );
      expect(erro.detalhes.map(({ campo }) => campo)).toEqual(['produtoId']);
    });
  });

  describe('PUT /api/painel/cardapio/ordenacao/categorias/:categoriaId/produtos', () => {
    const ordenar = (categoriaId: string, ids: string[]) =>
      chamar('put', `/ordenacao/categorias/${categoriaId}/produtos`, ana, {
        ids,
      });

    it('com a lista exata da categoria, responde 204 e regrava a ordem de 0 em diante', async () => {
      const a = await criar(ana, entrada({ nome: 'A' }));
      const b = await criar(ana, entrada({ nome: 'B' }));
      const c = await criar(ana, entrada({ nome: 'C' }));
      await chamar('delete', `/produtos/${b.id}`, ana).expect(204);
      const suco = await criar(ana, entrada({ categoriaId: bebidas }));

      const resposta = await ordenar(lanches, [c.id, a.id]);

      expect(resposta.status).toBe(204);
      expect(resposta.text).toBe('');
      expect((await cardapio(ana)).produtos).toEqual([
        { ...c, ordem: 0 },
        { ...a, ordem: 1 },
        suco,
      ]);
    });

    it('responde 422 ORDEM_INVALIDA com produto faltando, de outra categoria ou de outra loja, sem regravar', async () => {
      const a = await criar(ana, entrada({ nome: 'A' }));
      const b = await criar(ana, entrada({ nome: 'B' }));
      const suco = await criar(ana, entrada({ categoriaId: bebidas }));
      const doBeto = await deBeto();

      for (const ids of [[b.id], [b.id, a.id, suco.id], [b.id, doBeto.id]]) {
        expect(
          erroDa(await ordenar(lanches, ids), 422, 'ORDEM_INVALIDA').detalhes,
        ).toEqual([]);
      }
      expect((await cardapio(ana)).produtos).toEqual([a, b, suco]);
    });

    it('responde 404 CATEGORIA_NAO_ENCONTRADA para categoria de outra loja ou inexistente', async () => {
      const doBeto = await deBeto();

      for (const categoriaId of [pizzasDeBeto, INEXISTENTE]) {
        erroDa(
          await ordenar(categoriaId, [doBeto.id]),
          404,
          'CATEGORIA_NAO_ENCONTRADA',
        );
      }
      expect((await cardapio(beto)).produtos).toEqual([doBeto]);
    });
  });

  describe('efeitos nas outras rotas do cardápio', () => {
    it('GET devolve os produtos pela ordem da categoria e depois por ordem', async () => {
      const burger = await criar();
      const suco = await criar(ana, entrada({ categoriaId: bebidas }));
      const salada = await criar(ana, entrada({ nome: 'X-Salada' }));
      await deBeto();
      await chamar('put', '/ordenacao/categorias', ana, {
        ids: [bebidas, lanches],
      }).expect(204);
      await chamar('put', `/ordenacao/categorias/${lanches}/produtos`, ana, {
        ids: [salada.id, burger.id],
      }).expect(204);

      expect((await cardapio(ana)).produtos).toEqual([
        suco,
        { ...salada, ordem: 0 },
        { ...burger, ordem: 1 },
      ]);
    });

    it('DELETE de categoria com produtos responde 409 CATEGORIA_COM_PRODUTOS e não exclui; sem produtos, 204', async () => {
      const criado = await criar();

      expect(
        erroDa(
          await chamar('delete', `/categorias/${lanches}`, ana),
          409,
          'CATEGORIA_COM_PRODUTOS',
        ),
      ).toEqual({
        codigo: 'CATEGORIA_COM_PRODUTOS',
        mensagem:
          'A categoria ainda tem produtos. Exclua os produtos ou mude-os de categoria antes.',
        detalhes: [],
      });
      expect((await cardapio(ana)).categorias.map(({ id }) => id)).toEqual([
        lanches,
        bebidas,
      ]);

      await chamar('delete', `/produtos/${criado.id}`, ana).expect(204);
      await chamar('delete', `/categorias/${lanches}`, ana).expect(204);
    });

    it('quantidadeProdutos conta os produtos da loja que usam o grupo, e excluir o grupo o tira de todos os produtos da loja', async () => {
      const osDois = await criar();
      const soAdicionais = await criar(
        ana,
        entrada({ gruposOpcoesIds: [adicionais] }),
      );
      await criar(
        beto,
        entrada({ categoriaId: pizzasDeBeto, gruposOpcoesIds: [bordasDeBeto] }),
      );

      const contagem = async () =>
        (await cardapio(ana)).gruposOpcoes.map(
          ({ nome, quantidadeProdutos }) => [nome, quantidadeProdutos],
        );
      expect(await contagem()).toEqual([
        ['Adicionais', 2],
        ['Molhos', 1],
      ]);

      await chamar('delete', `/grupos-opcoes/${adicionais}`, ana).expect(204);

      expect((await cardapio(ana)).produtos).toEqual([
        { ...osDois, gruposOpcoesIds: [molhos] },
        { ...soAdicionais, gruposOpcoesIds: [] },
      ]);
      expect(await contagem()).toEqual([['Molhos', 1]]);
      expect((await cardapio(beto)).gruposOpcoes).toMatchObject([
        { quantidadeProdutos: 1 },
      ]);
    });
  });
});

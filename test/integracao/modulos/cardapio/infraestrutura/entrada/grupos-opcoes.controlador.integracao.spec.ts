import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';

import {
  grupoOpcoesSchema,
  type CriarGrupoOpcoesEntrada,
  type GrupoOpcoes,
} from '../../../../../../src/contratos';
import { MODELO_GRUPOS_OPCOES } from '../../../../../../src/modulos/cardapio/infraestrutura/saida/grupos-opcoes.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import {
  clientePainel,
  erroDa,
  INEXISTENTE,
  tokenSuperAdmin,
  type Metodo,
} from '../../../../../apoio/painel-http-teste';

const ID = /^[0-9a-f]{24}$/;

const adicionais: CriarGrupoOpcoesEntrada = {
  nome: 'Adicionais',
  minimo: 0,
  maximo: 2,
  opcoes: [
    { nome: 'Bacon', precoAdicional: 400, esgotada: false },
    { nome: 'Cheddar', precoAdicional: 300, esgotada: false },
  ],
};

describe('rotas de grupos de opções do cardápio do painel (aplicação inteira, contra o MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let ana: string;
  let beto: string;

  const chamar: ReturnType<typeof clientePainel>['chamar'] = (...argumentos) =>
    painel.chamar(...argumentos);
  const grupos = async (token: string) =>
    (await painel.cardapio(token)).gruposOpcoes;

  async function criar(
    token: string,
    entrada: CriarGrupoOpcoesEntrada = adicionais,
  ): Promise<GrupoOpcoes> {
    const resposta = await chamar('post', '/grupos-opcoes', token, entrada);
    expect(resposta.status).toBe(201);
    return grupoOpcoesSchema.parse(resposta.body);
  }

  beforeAll(async () => {
    app = await subirAplicacao();
    painel = clientePainel(app);
  });

  beforeEach(async () => {
    await painel.limpar(MODELO_GRUPOS_OPCOES);
    ana = await painel.cadastrar('ana');
    beto = await painel.cadastrar('beto');
  });

  afterAll(async () => {
    await app.close();
  });

  describe('acesso, nas quatro rotas', () => {
    const rotas: [Metodo, string][] = [
      ['post', '/grupos-opcoes'],
      ['put', `/grupos-opcoes/${INEXISTENTE}`],
      ['patch', `/grupos-opcoes/${INEXISTENTE}/opcoes/${INEXISTENTE}/esgotada`],
      ['delete', `/grupos-opcoes/${INEXISTENTE}`],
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
    it('devolve só os grupos da loja da sessão, por nome', async () => {
      const molhos = await criar(ana, { ...adicionais, nome: 'Molhos' });
      const extras = await criar(ana, { ...adicionais, nome: 'adicionais' });
      await criar(beto, { ...adicionais, nome: 'Bordas' });

      expect(await grupos(ana)).toEqual([extras, molhos]);
    });
  });

  describe('POST /api/painel/cardapio/grupos-opcoes', () => {
    it('responde 201 com o grupo, opções com id e na ordem enviada, e quantidadeProdutos 0', async () => {
      const criado = await criar(ana, {
        ...adicionais,
        nome: '  Adicionais  ',
      });

      expect(criado).toEqual({
        id: expect.stringMatching(ID) as string,
        nome: 'Adicionais',
        minimo: 0,
        maximo: 2,
        opcoes: [
          { id: expect.stringMatching(ID) as string, ...adicionais.opcoes[0] },
          { id: expect.stringMatching(ID) as string, ...adicionais.opcoes[1] },
        ],
        quantidadeProdutos: 0,
      });
      expect(await grupos(ana)).toEqual([criado]);
    });

    it('responde 400 VALIDACAO com mínimo acima das opções, máximo abaixo do mínimo ou sem opções', async () => {
      const minimo = erroDa(
        await chamar('post', '/grupos-opcoes', ana, {
          ...adicionais,
          minimo: 3,
          maximo: 3,
        }),
        400,
        'VALIDACAO',
      );
      expect(minimo.detalhes.map(({ campo }) => campo)).toEqual(['minimo']);
      for (const corpo of [
        { ...adicionais, minimo: 2, maximo: 1 },
        { ...adicionais, opcoes: [] },
      ]) {
        erroDa(
          await chamar('post', '/grupos-opcoes', ana, corpo),
          400,
          'VALIDACAO',
        );
      }
      expect(await grupos(ana)).toEqual([]);
    });
  });

  describe('PUT /api/painel/cardapio/grupos-opcoes/:grupoId', () => {
    it('mantém a opção com id, cria a sem id, exclui a que não veio e grava a ordem enviada', async () => {
      const criado = await criar(ana);
      const [bacon, cheddar] = criado.opcoes;

      const resposta = await chamar('put', `/grupos-opcoes/${criado.id}`, ana, {
        nome: 'Extras',
        minimo: 1,
        maximo: 2,
        opcoes: [
          { nome: 'Ovo', precoAdicional: 200, esgotada: false },
          { ...bacon, precoAdicional: 450 },
        ],
      }).expect(200);

      const salvo = grupoOpcoesSchema.parse(resposta.body);
      expect(salvo).toEqual({
        id: criado.id,
        nome: 'Extras',
        minimo: 1,
        maximo: 2,
        opcoes: [
          {
            id: expect.stringMatching(ID) as string,
            nome: 'Ovo',
            precoAdicional: 200,
            esgotada: false,
          },
          { ...bacon, precoAdicional: 450 },
        ],
        quantidadeProdutos: 0,
      });
      expect([bacon.id, cheddar.id]).not.toContain(salvo.opcoes[0].id);
      expect(await grupos(ana)).toEqual([salvo]);
    });

    it('responde 404 OPCAO_NAO_ENCONTRADA para id de opção que não é do grupo, sem alterar nada', async () => {
      const criado = await criar(ana);
      const outro = await criar(ana, { ...adicionais, nome: 'Molhos' });
      const deBeto = await criar(beto);

      for (const id of [outro.opcoes[0].id, deBeto.opcoes[0].id, INEXISTENTE]) {
        const erro = erroDa(
          await chamar('put', `/grupos-opcoes/${criado.id}`, ana, {
            ...adicionais,
            opcoes: [{ ...adicionais.opcoes[0], id }],
          }),
          404,
          'OPCAO_NAO_ENCONTRADA',
        );
        expect(erro).toEqual({
          codigo: 'OPCAO_NAO_ENCONTRADA',
          mensagem: 'Opção não encontrada.',
          detalhes: [],
        });
      }
      expect(await grupos(ana)).toEqual([criado, outro]);
    });

    it('responde 400 VALIDACAO para id de opção repetido, apontando o campo', async () => {
      const criado = await criar(ana);
      const [bacon, cheddar] = criado.opcoes;

      const erro = erroDa(
        await chamar('put', `/grupos-opcoes/${criado.id}`, ana, {
          ...adicionais,
          opcoes: [bacon, cheddar, bacon],
        }),
        400,
        'VALIDACAO',
      );
      expect(erro.detalhes).toEqual([
        { campo: 'opcoes.2.id', mensagem: 'Há opção repetida no grupo.' },
      ]);
      expect(await grupos(ana)).toEqual([criado]);
    });

    it('responde 400 VALIDACAO com id do grupo fora do formato', async () => {
      const erro = erroDa(
        await chamar('put', '/grupos-opcoes/123', ana, adicionais),
        400,
        'VALIDACAO',
      );
      expect(erro.detalhes.map(({ campo }) => campo)).toEqual(['grupoId']);
    });
  });

  describe('PATCH /api/painel/cardapio/grupos-opcoes/:grupoId/opcoes/:opcaoId/esgotada', () => {
    it('marca e desmarca a opção e devolve o grupo inteiro', async () => {
      const criado = await criar(ana);
      const [bacon, cheddar] = criado.opcoes;
      const caminho = `/grupos-opcoes/${criado.id}/opcoes/${cheddar.id}/esgotada`;

      const esgotada = await chamar('patch', caminho, ana, {
        esgotada: true,
      }).expect(200);
      expect(grupoOpcoesSchema.parse(esgotada.body)).toEqual({
        ...criado,
        opcoes: [bacon, { ...cheddar, esgotada: true }],
      });
      const disponivel = await chamar('patch', caminho, ana, {
        esgotada: false,
      }).expect(200);
      expect(grupoOpcoesSchema.parse(disponivel.body)).toEqual(criado);
    });

    it('responde 404 OPCAO_NAO_ENCONTRADA para opção de outro grupo ou inexistente', async () => {
      const criado = await criar(ana);
      const outro = await criar(ana, { ...adicionais, nome: 'Molhos' });

      for (const opcaoId of [outro.opcoes[0].id, INEXISTENTE]) {
        erroDa(
          await chamar(
            'patch',
            `/grupos-opcoes/${criado.id}/opcoes/${opcaoId}/esgotada`,
            ana,
            { esgotada: true },
          ),
          404,
          'OPCAO_NAO_ENCONTRADA',
        );
      }
      expect(await grupos(ana)).toEqual([criado, outro]);
    });

    it('responde 400 VALIDACAO sem o booleano ou com opcaoId fora do formato', async () => {
      const criado = await criar(ana);

      erroDa(
        await chamar(
          'patch',
          `/grupos-opcoes/${criado.id}/opcoes/${criado.opcoes[0].id}/esgotada`,
          ana,
          { esgotada: 'sim' },
        ),
        400,
        'VALIDACAO',
      );
      erroDa(
        await chamar(
          'patch',
          `/grupos-opcoes/${criado.id}/opcoes/xyz/esgotada`,
          ana,
          { esgotada: true },
        ),
        400,
        'VALIDACAO',
      );
    });
  });

  describe('DELETE /api/painel/cardapio/grupos-opcoes/:grupoId', () => {
    it('responde 204 sem corpo e o grupo some do cardápio', async () => {
      const criado = await criar(ana);
      const molhos = await criar(ana, { ...adicionais, nome: 'Molhos' });

      const resposta = await chamar(
        'delete',
        `/grupos-opcoes/${criado.id}`,
        ana,
      );

      expect(resposta.status).toBe(204);
      expect(resposta.text).toBe('');
      expect(await grupos(ana)).toEqual([molhos]);
    });
  });

  describe('grupo de outra loja ou inexistente: 404 GRUPO_OPCOES_NAO_ENCONTRADO, sem alterar nada', () => {
    const casos: [
      string,
      Metodo,
      (grupo: string, opcao: string) => string,
      object?,
    ][] = [
      ['PUT', 'put', (grupo) => `/grupos-opcoes/${grupo}`, adicionais],
      [
        'PATCH',
        'patch',
        (grupo, opcao) => `/grupos-opcoes/${grupo}/opcoes/${opcao}/esgotada`,
        { esgotada: true },
      ],
      ['DELETE', 'delete', (grupo) => `/grupos-opcoes/${grupo}`, undefined],
    ];

    it.each(casos)('%s', async (_nome, metodo, caminho, corpo) => {
      const deBeto = await criar(beto, { ...adicionais, nome: 'Bordas' });

      for (const id of [deBeto.id, INEXISTENTE]) {
        const erro = erroDa(
          await chamar(metodo, caminho(id, deBeto.opcoes[0].id), ana, corpo),
          404,
          'GRUPO_OPCOES_NAO_ENCONTRADO',
        );
        expect(erro).toEqual({
          codigo: 'GRUPO_OPCOES_NAO_ENCONTRADO',
          mensagem: 'Grupo de opções não encontrado.',
          detalhes: [],
        });
      }
      expect(await grupos(beto)).toEqual([deBeto]);
    });
  });
});

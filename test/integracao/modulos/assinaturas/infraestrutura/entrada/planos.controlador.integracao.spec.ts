import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';

import {
  listaPlanosSchema,
  planoSchema,
  type Plano,
} from '../../../../../../src/contratos';
import { MODELO_PLANOS } from '../../../../../../src/modulos/assinaturas/infraestrutura/saida/planos.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import {
  clientePainel,
  erroDa,
  INEXISTENTE,
  tokenSuperAdmin,
  type Metodo,
} from '../../../../../apoio/painel-http-teste';

const BASICO = { nome: 'Básico', valorMensal: 4900 };

describe('rotas de planos do Super Admin (aplicação inteira, contra o MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let admin: string;

  const chamar: ReturnType<typeof clientePainel>['chamar'] = (...argumentos) =>
    painel.chamar(...argumentos);

  async function criar(corpo: object = BASICO): Promise<Plano> {
    const resposta = await chamar('post', '', admin, corpo);
    expect(resposta.status).toBe(201);
    return planoSchema.parse(resposta.body);
  }

  async function listar(): Promise<Plano[]> {
    const resposta = await chamar('get', '', admin);
    expect(resposta.status).toBe(200);
    return listaPlanosSchema.parse(resposta.body).planos;
  }

  beforeAll(async () => {
    app = await subirAplicacao();
    painel = clientePainel(app, '/api/admin/planos');
    admin = tokenSuperAdmin();
  });

  beforeEach(async () => {
    await painel.limpar(MODELO_PLANOS);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('acesso, nas quatro rotas', () => {
    const rotas: [Metodo, string][] = [
      ['get', ''],
      ['post', ''],
      ['put', `/${INEXISTENTE}`],
      ['patch', `/${INEXISTENTE}/ativo`],
    ];

    it.each(rotas)(
      '%s %s responde 401 NAO_AUTENTICADO sem token',
      async (metodo, caminho) => {
        erroDa(await chamar(metodo, caminho), 401, 'NAO_AUTENTICADO');
      },
    );

    it.each(rotas)(
      '%s %s responde 403 ACESSO_NEGADO com token de lojista',
      async (metodo, caminho) => {
        const lojista = await painel.cadastrar('ana');
        erroDa(await chamar(metodo, caminho, lojista), 403, 'ACESSO_NEGADO');
      },
    );
  });

  describe('GET /api/admin/planos', () => {
    it('sem planos: lista vazia', async () => {
      expect(await listar()).toEqual([]);
    });

    it('RF31: ativos e inativos na ordem de cadastro', async () => {
      const primeiro = await criar({ nome: 'Zeta', valorMensal: 100 });
      const segundo = await criar({ nome: 'Alfa', valorMensal: 200 });
      const inativo = await chamar('patch', `/${primeiro.id}/ativo`, admin, {
        ativo: false,
      });

      expect(await listar()).toEqual([inativo.body, segundo]);
    });
  });

  describe('POST /api/admin/planos', () => {
    it('RF31: responde 201 ativo; nomes repetidos são aceitos', async () => {
      expect(await criar()).toEqual({
        id: expect.any(String) as string,
        ...BASICO,
        ativo: true,
        criadoEm: expect.any(String) as string,
      });
      await criar();
      expect(await listar()).toHaveLength(2);
    });

    it.each([
      ['nome com 1 caractere', { nome: 'A', valorMensal: 100 }, 'nome'],
      [
        'nome com 61 caracteres',
        { nome: 'A'.repeat(61), valorMensal: 100 },
        'nome',
      ],
      ['valor 0', { nome: 'Básico', valorMensal: 0 }, 'valorMensal'],
      [
        'valor com casas decimais',
        { nome: 'Básico', valorMensal: 10.5 },
        'valorMensal',
      ],
      [
        'valor acima do teto',
        { nome: 'Básico', valorMensal: 10_000_001 },
        'valorMensal',
      ],
    ])('VALIDACAO: %s', async (_caso, corpo, campo) => {
      const erro = erroDa(
        await chamar('post', '', admin, corpo),
        400,
        'VALIDACAO',
      );
      expect(erro.detalhes.map((d) => d.campo)).toContain(campo);
      expect(await listar()).toEqual([]);
    });

    it('ignora campos extras do corpo, como ativo', async () => {
      const resposta = await chamar('post', '', admin, {
        ...BASICO,
        ativo: false,
      });
      expect(planoSchema.parse(resposta.body).ativo).toBe(true);
    });
  });

  describe('PUT /api/admin/planos/:planoId', () => {
    it('aceite do RF31: troca nome e valor sem mudar o ativo, e a lista seguinte traz o valor novo', async () => {
      const plano = await criar();
      await chamar('patch', `/${plano.id}/ativo`, admin, { ativo: false });

      const resposta = await chamar('put', `/${plano.id}`, admin, {
        nome: 'Essencial',
        valorMensal: 5500,
      });

      expect(resposta.status).toBe(200);
      expect(planoSchema.parse(resposta.body)).toMatchObject({
        id: plano.id,
        nome: 'Essencial',
        valorMensal: 5500,
        ativo: false,
      });
      expect((await listar())[0]).toMatchObject({ valorMensal: 5500 });
    });

    it('VALIDACAO com valor inválido', async () => {
      const plano = await criar();
      erroDa(
        await chamar('put', `/${plano.id}`, admin, {
          nome: 'Básico',
          valorMensal: 0,
        }),
        400,
        'VALIDACAO',
      );
    });

    it('plano inexistente: 404 PLANO_NAO_ENCONTRADO', async () => {
      erroDa(
        await chamar('put', `/${INEXISTENTE}`, admin, BASICO),
        404,
        'PLANO_NAO_ENCONTRADO',
      );
    });
  });

  describe('PATCH /api/admin/planos/:planoId/ativo', () => {
    it('RNF10: desativar e ativar, repetidos, respondem 200 com o mesmo valor', async () => {
      const plano = await criar();

      for (const ativo of [false, false, true, true]) {
        const resposta = await chamar('patch', `/${plano.id}/ativo`, admin, {
          ativo,
        });
        expect(resposta.status).toBe(200);
        expect(planoSchema.parse(resposta.body).ativo).toBe(ativo);
      }
    });

    it('plano inexistente: 404 PLANO_NAO_ENCONTRADO', async () => {
      erroDa(
        await chamar('patch', `/${INEXISTENTE}/ativo`, admin, { ativo: true }),
        404,
        'PLANO_NAO_ENCONTRADO',
      );
    });
  });
});

import type { INestApplication } from '@nestjs/common';
import type { App } from 'supertest/types';

import {
  entregadorSchema,
  listaEntregadoresSchema,
  type Entregador,
} from '../../../../../../src/contratos';
import { MODELO_ENTREGADORES } from '../../../../../../src/modulos/entregadores/infraestrutura/saida/entregadores.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import {
  clientePainel,
  erroDa,
  INEXISTENTE,
  tokenSuperAdmin,
  type Metodo,
} from '../../../../../apoio/painel-http-teste';

const JOAO = { nome: 'João', whatsapp: '11987654321' };

describe('rotas de entregadores do painel (aplicação inteira, contra o MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let ana: string;
  let beto: string;

  const chamar: ReturnType<typeof clientePainel>['chamar'] = (...argumentos) =>
    painel.chamar(...argumentos);

  async function criar(token: string, corpo: object): Promise<Entregador> {
    const resposta = await chamar('post', '', token, corpo);
    expect(resposta.status).toBe(201);
    return entregadorSchema.parse(resposta.body);
  }

  async function listar(token: string): Promise<Entregador[]> {
    const resposta = await chamar('get', '', token);
    expect(resposta.status).toBe(200);
    return listaEntregadoresSchema.parse(resposta.body).entregadores;
  }

  beforeAll(async () => {
    app = await subirAplicacao();
    painel = clientePainel(app, '/api/painel/entregadores');
  });

  beforeEach(async () => {
    await painel.limpar(MODELO_ENTREGADORES);
    ana = await painel.cadastrar('ana');
    beto = await painel.cadastrar('beto');
  });

  afterAll(async () => {
    await app.close();
  });

  describe('acesso, nas três rotas', () => {
    const rotas: [Metodo, string][] = [
      ['get', ''],
      ['post', ''],
      ['patch', `/${INEXISTENTE}/ativo`],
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

  describe('GET /api/painel/entregadores', () => {
    it('loja nova: lista vazia', async () => {
      expect(await listar(ana)).toEqual([]);
    });

    it('ativos e inativos na ordem de cadastro, sem os de outra loja (RNF14)', async () => {
      const primeiro = await criar(ana, { ...JOAO, nome: 'Zé' });
      const segundo = await criar(ana, { ...JOAO, nome: 'Ana' });
      await criar(beto, JOAO);
      const inativo = await chamar('patch', `/${primeiro.id}/ativo`, ana, {
        ativo: false,
      });

      expect(await listar(ana)).toEqual([inativo.body, segundo]);
      expect(await listar(beto)).toHaveLength(1);
    });
  });

  describe('POST /api/painel/entregadores', () => {
    it('responde 201 com o entregador ativo, sem espaços nas pontas do nome', async () => {
      expect(await criar(ana, { ...JOAO, nome: '  João ' })).toEqual({
        id: expect.any(String) as string,
        ...JOAO,
        ativo: true,
      });
    });

    it.each([
      ['nome curto', { ...JOAO, nome: 'J' }, 'nome'],
      ['nome longo', { ...JOAO, nome: 'x'.repeat(81) }, 'nome'],
      [
        'whatsapp com máscara',
        { ...JOAO, whatsapp: '(11) 98765-4321' },
        'whatsapp',
      ],
      ['whatsapp curto', { ...JOAO, whatsapp: '119876543' }, 'whatsapp'],
      ['sem campos', {}, 'nome'],
    ])('responde 400 VALIDACAO com %s', async (_caso, corpo, campo) => {
      const erro = erroDa(
        await chamar('post', '', ana, corpo),
        400,
        'VALIDACAO',
      );
      expect(erro.detalhes.map((d) => d.campo)).toContain(campo);
      expect(await listar(ana)).toEqual([]);
    });

    it('aceita nome de 2 e de 80 caracteres e whatsapp de 10 e 11 dígitos', async () => {
      await criar(ana, { nome: 'Jo', whatsapp: '1187654321' });
      await criar(ana, { nome: 'x'.repeat(80), whatsapp: '11987654321' });
    });
  });

  describe('PATCH /api/painel/entregadores/:entregadorId/ativo', () => {
    it('desativa e reativa; repetir o mesmo valor responde 200', async () => {
      const { id } = await criar(ana, JOAO);

      for (const ativo of [false, false, true, true]) {
        const resposta = await chamar('patch', `/${id}/ativo`, ana, { ativo });
        expect(resposta.status).toBe(200);
        expect(entregadorSchema.parse(resposta.body)).toEqual({
          id,
          ...JOAO,
          ativo,
        });
      }
    });

    it('responde 400 VALIDACAO com ativo ausente e com id fora do formato', async () => {
      const { id } = await criar(ana, JOAO);

      const semAtivo = erroDa(
        await chamar('patch', `/${id}/ativo`, ana, {}),
        400,
        'VALIDACAO',
      );
      expect(semAtivo.detalhes.map((d) => d.campo)).toEqual(['ativo']);
      const idRuim = erroDa(
        await chamar('patch', '/123/ativo', ana, { ativo: true }),
        400,
        'VALIDACAO',
      );
      expect(idRuim.detalhes.map((d) => d.campo)).toEqual(['entregadorId']);
    });

    it('entregador de outra loja ou inexistente: 404 ENTREGADOR_NAO_ENCONTRADO, sem alterar nada (RNF14)', async () => {
      const deAna = await criar(ana, JOAO);

      for (const id of [deAna.id, INEXISTENTE]) {
        erroDa(
          await chamar('patch', `/${id}/ativo`, beto, { ativo: false }),
          404,
          'ENTREGADOR_NAO_ENCONTRADO',
        );
      }
      expect(await listar(ana)).toEqual([deAna]);
    });
  });
});

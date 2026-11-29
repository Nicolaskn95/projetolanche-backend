import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  assinaturaLojaSchema,
  listaPlanosDisponiveisSchema,
  planoSchema,
  type AssinaturaLoja,
  type Plano,
} from '../../../../../../src/contratos';
import { VarrerAssinaturas } from '../../../../../../src/modulos/assinaturas/aplicacao/casos-de-uso/varrer-assinaturas.caso-de-uso';
import {
  REPOSITORIO_ASSINATURAS,
  type RepositorioAssinaturas,
} from '../../../../../../src/modulos/assinaturas/aplicacao/portas/repositorio-assinaturas.porta';
import {
  MODELO_ASSINATURAS,
  type DocumentoAssinatura,
} from '../../../../../../src/modulos/assinaturas/infraestrutura/saida/assinaturas.esquema';
import { MODELO_PLANOS } from '../../../../../../src/modulos/assinaturas/infraestrutura/saida/planos.esquema';
import {
  MODELO_LOJAS,
  type DocumentoLoja,
} from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { MODELO_USUARIOS } from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/usuarios.esquema';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import {
  clientePainel,
  erroDa,
  tokenSuperAdmin,
  type Metodo,
} from '../../../../../apoio/painel-http-teste';

const SETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;

describe('rotas de assinatura do painel (aplicação inteira, contra o MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let assinaturas: Model<DocumentoAssinatura>;
  let lojas: Model<DocumentoLoja>;
  let usuarios: Model<unknown>;

  const chamar: ReturnType<typeof clientePainel>['chamar'] = (...argumentos) =>
    painel.chamar(...argumentos);

  async function obter(token: string): Promise<AssinaturaLoja> {
    const resposta = await chamar('get', '', token);
    expect(resposta.status).toBe(200);
    return assinaturaLojaSchema.parse(resposta.body);
  }

  const criadaEm = async (slug: string) =>
    (await lojas.findOne({ slug }).lean())!.criadoEm;

  beforeAll(async () => {
    app = await subirAplicacao();
    painel = clientePainel(app, '/api/painel/assinatura');
    assinaturas = app.get(getModelToken(MODELO_ASSINATURAS), { strict: false });
    lojas = app.get(getModelToken(MODELO_LOJAS), { strict: false });
    usuarios = app.get(getModelToken(MODELO_USUARIOS), { strict: false });
  });

  beforeEach(async () => {
    await painel.limpar(MODELO_ASSINATURAS, MODELO_PLANOS);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('acesso, nas duas rotas', () => {
    const rotas: [Metodo, string][] = [
      ['get', ''],
      ['get', '/planos'],
    ];

    it.each(rotas)(
      '%s %s responde 401 NAO_AUTENTICADO sem token',
      async (m, c) => {
        erroDa(await chamar(m, c), 401, 'NAO_AUTENTICADO');
      },
    );

    it.each(rotas)(
      '%s %s responde 403 ACESSO_NEGADO com token de Super Admin',
      async (m, c) => {
        erroDa(await chamar(m, c, tokenSuperAdmin()), 403, 'ACESSO_NEGADO');
      },
    );
  });

  describe('cadastro (RF32)', () => {
    it('loja nova nasce com a assinatura em teste, 7 dias depois da criação da loja', async () => {
      const token = await painel.cadastrar('ana');

      const documento = await assinaturas.findOne().lean();
      expect(documento).toMatchObject({
        situacao: 'sem_assinatura',
        planoId: null,
        valorMensal: null,
        proximaCobrancaEm: null,
        idMercadoPago: null,
      });
      expect(documento?.fimTeste.getTime()).toBe(
        (await criadaEm('lanche-ana')).getTime() + SETE_DIAS_MS,
      );
      expect(await obter(token)).toEqual({
        situacaoLoja: 'teste',
        situacao: 'sem_assinatura',
        fimTeste: documento?.fimTeste.toISOString(),
        plano: null,
        proximaCobrancaEm: null,
        vencimentoEm: documento?.fimTeste.toISOString(),
        bloqueioEm: new Date(
          documento!.fimTeste.getTime() + 3 * 24 * 60 * 60 * 1000,
        ).toISOString(),
        bloqueadaPeloSuperAdmin: false,
      });
    });

    it('falha no meio do cadastro não deixa loja, usuário nem assinatura', async () => {
      const repositorio = app.get<RepositorioAssinaturas>(
        REPOSITORIO_ASSINATURAS,
        { strict: false },
      );
      jest
        .spyOn(repositorio, 'criarEmTeste')
        .mockRejectedValueOnce(new Error('banco fora'));

      await request(app.getHttpServer())
        .post('/api/autenticacao/cadastro')
        .send({
          nome: 'Dono',
          email: 'dono@exemplo.com',
          senha: 'senha-forte-123',
          nomeLoja: 'Lanche',
          slug: 'lanche-falha',
        })
        .expect(500);

      expect(await lojas.countDocuments()).toBe(0);
      expect(await usuarios.countDocuments()).toBe(0);
      expect(await assinaturas.countDocuments()).toBe(0);
    });
  });

  describe('GET /api/painel/assinatura', () => {
    it('loja anterior à etapa 6: responde com o fim do teste contado de lojas.criadoEm e grava o documento', async () => {
      const token = await painel.cadastrar('ana');
      await assinaturas.deleteMany({});

      const assinatura = await obter(token);

      expect(new Date(assinatura.fimTeste).getTime()).toBe(
        (await criadaEm('lanche-ana')).getTime() + SETE_DIAS_MS,
      );
      expect(await assinaturas.countDocuments()).toBe(1);
    });

    it('segunda versão: documento anterior (sem vencimentoEm) responde o vencimento no fim do teste, o bloqueio 3 dias depois e o bloqueio pelo Super Admin', async () => {
      const token = await painel.cadastrar('ana');
      const fimTeste = new Date('2026-12-01T10:00:00.000Z');
      await assinaturas.collection.updateOne(
        {},
        { $set: { fimTeste }, $unset: { vencimentoEm: '' } },
      );
      await lojas.updateOne(
        { slug: 'lanche-ana' },
        { situacao: 'bloqueada', bloqueadaPeloSuperAdmin: true },
      );

      const assinatura = await obter(token);

      expect(assinatura).toMatchObject({
        situacaoLoja: 'bloqueada',
        fimTeste: '2026-12-01T10:00:00.000Z',
        vencimentoEm: '2026-12-01T10:00:00.000Z',
        bloqueioEm: '2026-12-04T10:00:00.000Z',
        bloqueadaPeloSuperAdmin: true,
      });
    });

    it('duas leituras ao mesmo tempo gravam uma assinatura só', async () => {
      const token = await painel.cadastrar('ana');
      await assinaturas.deleteMany({});

      const respostas = await Promise.all([
        chamar('get', '', token),
        chamar('get', '', token),
      ]);

      expect(respostas.map((r) => r.status)).toEqual([200, 200]);
      expect(await assinaturas.countDocuments()).toBe(1);
    });

    it('RNF14: cada loja vê a própria assinatura', async () => {
      const ana = await painel.cadastrar('ana');
      const bia = await painel.cadastrar('bia');
      await lojas.updateOne({ slug: 'lanche-bia' }, { situacao: 'ativa' });
      await assinaturas.updateOne(
        { tenantId: (await lojas.findOne({ slug: 'lanche-bia' }))!._id },
        { fimTeste: new Date('2030-01-01T00:00:00.000Z') },
      );

      expect(await obter(ana)).toMatchObject({ situacaoLoja: 'teste' });
      expect(await obter(bia)).toMatchObject({
        situacaoLoja: 'ativa',
        fimTeste: '2030-01-01T00:00:00.000Z',
      });
    });
  });

  describe('GET /api/painel/assinatura/planos', () => {
    it('traz só os planos ativos, na ordem de cadastro, sem ativo nem criadoEm', async () => {
      const token = await painel.cadastrar('ana');
      const admin = tokenSuperAdmin();
      const criarPlano = async (corpo: object): Promise<Plano> =>
        planoSchema.parse(
          (
            await request(app.getHttpServer())
              .post('/api/admin/planos')
              .set('Authorization', `Bearer ${admin}`)
              .send(corpo)
              .expect(201)
          ).body,
        );
      const basico = await criarPlano({ nome: 'Básico', valorMensal: 4900 });
      const antigo = await criarPlano({ nome: 'Antigo', valorMensal: 1900 });
      const pro = await criarPlano({ nome: 'Pro', valorMensal: 9900 });
      await request(app.getHttpServer())
        .patch(`/api/admin/planos/${antigo.id}/ativo`)
        .set('Authorization', `Bearer ${admin}`)
        .send({ ativo: false })
        .expect(200);

      const resposta = await chamar('get', '/planos', token);

      expect(resposta.status).toBe(200);
      expect(listaPlanosDisponiveisSchema.parse(resposta.body)).toEqual({
        planos: [
          { id: basico.id, nome: 'Básico', valorMensal: 4900 },
          { id: pro.id, nome: 'Pro', valorMensal: 9900 },
        ],
      });
      expect(resposta.body).toEqual(
        listaPlanosDisponiveisSchema.parse(resposta.body),
      );
    });
  });

  describe('varredura (job varrer-assinaturas)', () => {
    it('cria as assinaturas que faltam e, rodada de novo, não cria nada', async () => {
      await painel.cadastrar('ana');
      await painel.cadastrar('bia');
      const bia = await lojas.findOne({ slug: 'lanche-bia' }).lean();
      await assinaturas.deleteOne({ tenantId: bia!._id });
      const varrer = app.get(VarrerAssinaturas, { strict: false });

      expect(await varrer.executar()).toBe(1);
      expect(await varrer.executar()).toBe(0);

      expect(await assinaturas.countDocuments()).toBe(2);
      const recriada = await assinaturas.findOne({ tenantId: bia!._id }).lean();
      expect(recriada?.fimTeste.getTime()).toBe(
        bia!.criadoEm.getTime() + SETE_DIAS_MS,
      );
    });
  });
});

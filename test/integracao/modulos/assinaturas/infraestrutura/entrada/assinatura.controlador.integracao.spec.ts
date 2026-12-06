import type { INestApplication } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { decode } from 'jsonwebtoken';
import request from 'supertest';
import type { App } from 'supertest/types';

import {
  assinaturaLojaSchema,
  listaPlanosDisponiveisSchema,
  planoSchema,
  type AssinaturaLoja,
  type Plano,
} from '../../../../../../src/contratos';
import { ReavaliarSituacaoLoja } from '../../../../../../src/modulos/assinaturas/aplicacao/casos-de-uso/reavaliar-situacao-loja.caso-de-uso';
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
import { inicioSemPagamento } from '../../../../../../src/modulos/assinaturas/dominio/situacao-da-loja';
import { lerConfiguracao } from '../../../../../../src/compartilhado/configuracao/configuracao';
import { subirAplicacao } from '../../../../../apoio/aplicacao-teste';
import { assinarToken } from '../../../../../apoio/controlador-acesso-teste';
import {
  apagarEmailsPara,
  emailsPara,
  esperarEmailPara,
} from '../../../../../apoio/mailpit';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';
import {
  clientePainel,
  erroDa,
  tokenSuperAdmin,
  type Metodo,
} from '../../../../../apoio/painel-http-teste';

const SETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;
const TRES_DIAS_MS = 3 * 24 * 60 * 60 * 1000;

describe('rotas de assinatura do painel (aplicação inteira, contra o MongoDB de teste)', () => {
  let app: INestApplication<App>;
  let painel: ReturnType<typeof clientePainel>;
  let assinaturas: Model<DocumentoAssinatura>;
  let lojas: Model<DocumentoLoja>;
  let usuarios: Model<unknown>;
  let relogio: RelogioFixo;

  const relogioEm = (instante: Date) =>
    relogio.avancar(instante.getTime() - relogio.agora().getTime());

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
    relogio = new RelogioFixo(new Date());
    app = await subirAplicacao({}, relogio);
    painel = clientePainel(app, '/api/painel/assinatura');
    assinaturas = app.get(getModelToken(MODELO_ASSINATURAS), { strict: false });
    lojas = app.get(getModelToken(MODELO_LOJAS), { strict: false });
    usuarios = app.get(getModelToken(MODELO_USUARIOS), { strict: false });
  });

  beforeEach(async () => {
    await painel.limpar(MODELO_ASSINATURAS, MODELO_PLANOS);
    relogioEm(new Date());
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
          senha: 'Senha-forte-123',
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
      await assinaturas.updateOne(
        { tenantId: (await lojas.findOne({ slug: 'lanche-bia' }))!._id },
        {
          fimTeste: new Date('2026-01-01T00:00:00.000Z'),
          vencimentoEm: new Date('2030-01-01T00:00:00.000Z'),
        },
      );

      expect(await obter(ana)).toMatchObject({ situacaoLoja: 'teste' });
      expect(await obter(bia)).toMatchObject({
        situacaoLoja: 'ativa',
        fimTeste: '2026-01-01T00:00:00.000Z',
        vencimentoEm: '2030-01-01T00:00:00.000Z',
      });
      expect(
        (await lojas.findOne({ slug: 'lanche-ana' }).lean())?.situacao,
      ).toBe('teste');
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

  describe('B48: falta de pagamento, tolerância e bloqueio (RF33; E6-1 (a), E6-8 (a), E6-12 (b))', () => {
    const EMAIL = 'b48-ana@exemplo.com';
    const cardapio = async () =>
      (
        await request(app.getHttpServer())
          .get('/api/publico/lojas/lanche-b48-ana/cardapio')
          .expect(200)
      ).body as {
        loja: {
          recebendoPedidos: boolean;
          motivoIndisponibilidade: string | null;
        };
      };

    let token: string;
    /** O token de acesso vence com o relógio adiantado: assina de novo no instante do relógio. */
    const situacaoAgora = () => {
      const { sub, papel, tenantId, sid } = decode(token) as Record<
        string,
        unknown
      >;
      return obter(
        assinarToken(
          { sub, papel, tenantId, sid },
          {
            segredo: lerConfiguracao(process.env).jwtSegredo,
            iat: Math.floor(relogio.agora().getTime() / 1000),
          },
        ),
      );
    };

    beforeEach(() => apagarEmailsPara(EMAIL));

    it('teste vencido: às 00:00 do dia seguinte fica inadimplente com um e-mail; depois de bloqueioEm, bloqueada no cardápio', async () => {
      token = await painel.cadastrar('b48-ana');
      const { fimTeste } = (await assinaturas.findOne().lean())!;
      const bloqueioEm = new Date(fimTeste.getTime() + TRES_DIAS_MS);

      relogioEm(new Date(inicioSemPagamento(fimTeste).getTime() - 1));
      expect((await situacaoAgora()).situacaoLoja).toBe('teste');

      relogioEm(inicioSemPagamento(fimTeste));
      expect(await situacaoAgora()).toMatchObject({
        situacaoLoja: 'inadimplente',
        vencimentoEm: fimTeste.toISOString(),
        bloqueioEm: bloqueioEm.toISOString(),
      });
      const email = await esperarEmailPara(EMAIL);
      expect(email.assunto).toBe('Seu teste grátis terminou');
      expect(email.texto).toContain(
        'O teste grátis da loja Lanche b48-ana terminou em',
      );
      expect((await cardapio()).loja.motivoIndisponibilidade).not.toBe(
        'bloqueada',
      );

      await situacaoAgora();
      await app.get(VarrerAssinaturas, { strict: false }).executar();
      relogioEm(bloqueioEm);
      expect((await situacaoAgora()).situacaoLoja).toBe('bloqueada');
      expect((await cardapio()).loja).toMatchObject({
        recebendoPedidos: false,
        motivoIndisponibilidade: 'bloqueada',
      });
      await new Promise((resolver) => setTimeout(resolver, 500));
      expect(await emailsPara(EMAIL)).toHaveLength(1);
    });

    it('a varredura grava o vencimento nos documentos sem o campo e reavalia só as lojas do filtro', async () => {
      await painel.cadastrar('b48-ana');
      await painel.cadastrar('b48-bia');
      await assinaturas.collection.updateMany(
        {},
        { $unset: { vencimentoEm: '', avisoVencimentoEm: '' } },
      );
      const bia = await lojas.findOne({ slug: 'lanche-b48-bia' }).lean();
      await assinaturas.updateOne(
        { tenantId: bia!._id },
        { fimTeste: new Date(relogio.agora().getTime() + 30 * SETE_DIAS_MS) },
      );
      const fimTesteDe = (await assinaturas
        .findOne({
          tenantId: (await lojas.findOne({ slug: 'lanche-b48-ana' }).lean())!
            ._id,
        })
        .lean())!;
      const { fimTeste } = fimTesteDe;
      relogioEm(inicioSemPagamento(fimTeste));
      const reavaliar = jest.spyOn(
        app.get(ReavaliarSituacaoLoja, { strict: false }),
        'executar',
      );

      await app.get(VarrerAssinaturas, { strict: false }).executar();

      expect(reavaliar.mock.calls.map(([id]) => id.toString())).toEqual([
        fimTesteDe.tenantId.toString(),
      ]);
      reavaliar.mockRestore();
      expect(
        await assinaturas.countDocuments({ vencimentoEm: { $exists: false } }),
      ).toBe(0);
      expect(
        (await lojas.findOne({ slug: 'lanche-b48-ana' }).lean())?.situacao,
      ).toBe('inadimplente');
      expect(
        (await lojas.findOne({ slug: 'lanche-b48-bia' }).lean())?.situacao,
      ).toBe('teste');
      expect((await esperarEmailPara(EMAIL)).assunto).toBe(
        'Seu teste grátis terminou',
      );
    });
  });
});

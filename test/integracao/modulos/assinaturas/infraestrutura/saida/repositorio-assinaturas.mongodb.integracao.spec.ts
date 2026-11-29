import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import { Types, type Model } from 'mongoose';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import {
  REPOSITORIO_COBRANCAS_ASSINATURA,
  type RepositorioCobrancasAssinatura,
} from '../../../../../../src/modulos/assinaturas/aplicacao/portas/repositorio-cobrancas-assinatura.porta';
import {
  MODELO_COBRANCAS_ASSINATURA,
  type DocumentoCobrancaAssinatura,
} from '../../../../../../src/modulos/assinaturas/infraestrutura/saida/cobrancas-assinatura.esquema';
import {
  REPOSITORIO_ASSINATURAS,
  type RepositorioAssinaturas,
} from '../../../../../../src/modulos/assinaturas/aplicacao/portas/repositorio-assinaturas.porta';
import { AssinaturasModule } from '../../../../../../src/modulos/assinaturas/assinaturas.module';
import {
  MODELO_ASSINATURAS,
  type DocumentoAssinatura,
} from '../../../../../../src/modulos/assinaturas/infraestrutura/saida/assinaturas.esquema';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../../apoio/modulo-banco-teste';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BIA = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const CRIADA_ANA = new Date('2026-11-01T12:00:00.000Z');
const CRIADA_BIA = new Date('2026-11-05T08:00:00.000Z');

describe('RepositorioAssinaturasMongodb (MongoDB de teste; RF32, RNF14)', () => {
  let modulo: TestingModule;
  let repositorio: RepositorioAssinaturas;
  let modelo: Model<DocumentoAssinatura>;

  beforeAll(async () => {
    modulo = await compilarComBanco(AssinaturasModule);
    repositorio = modulo.get(REPOSITORIO_ASSINATURAS, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_ASSINATURAS), { strict: false });
  });
  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_ASSINATURAS);
  });
  afterAll(async () => {
    await modulo.close();
  });

  it('obterOuCriar grava a assinatura em teste da loja anterior à etapa 6, com o fim do teste 7 dias depois', async () => {
    expect(await repositorio.obterOuCriar(ANA, CRIADA_ANA)).toEqual({
      tenantId: ANA,
      situacao: 'sem_assinatura',
      fimTeste: new Date('2026-11-08T12:00:00.000Z'),
      planoId: null,
      valorMensal: null,
      proximaCobrancaEm: null,
      idMercadoPago: null,
      vencimentoEm: new Date('2026-11-08T12:00:00.000Z'),
    });
    expect(await modelo.countDocuments()).toBe(1);
  });

  it('leituras ao mesmo tempo gravam um só documento', async () => {
    const lidas = await Promise.all(
      Array.from({ length: 10 }, () =>
        repositorio.obterOuCriar(ANA, CRIADA_ANA),
      ),
    );

    expect(await modelo.countDocuments()).toBe(1);
    expect(new Set(lidas.map((a) => a.fimTeste.getTime())).size).toBe(1);
  });

  it('criarEmTeste diz se criou e não sobrescreve a assinatura existente', async () => {
    expect(await repositorio.criarEmTeste(ANA, CRIADA_ANA)).toBe(true);
    await modelo.updateOne({ tenantId: ANA }, { situacao: 'autorizada' });

    expect(await repositorio.criarEmTeste(ANA, CRIADA_BIA)).toBe(false);

    const existente = await repositorio.obterOuCriar(ANA, CRIADA_BIA);
    expect(existente).toMatchObject({
      situacao: 'autorizada',
      fimTeste: new Date('2026-11-08T12:00:00.000Z'),
    });
  });

  it('criarEmTeste ao mesmo tempo: uma criação só, sem erro para as outras', async () => {
    const criou = await Promise.all(
      Array.from({ length: 10 }, () =>
        repositorio.criarEmTeste(ANA, CRIADA_ANA),
      ),
    );

    expect(criou.filter(Boolean)).toHaveLength(1);
    expect(await modelo.countDocuments()).toBe(1);
  });

  it('RNF14: cada loja lê só a própria assinatura', async () => {
    await repositorio.obterOuCriar(ANA, CRIADA_ANA);
    await repositorio.obterOuCriar(BIA, CRIADA_BIA);
    const planoId = '000000000000000000000001';
    await modelo.updateOne({ tenantId: BIA }, { planoId, valorMensal: 4900 });

    expect(await repositorio.obterOuCriar(ANA, CRIADA_ANA)).toMatchObject({
      tenantId: ANA,
      planoId: null,
      valorMensal: null,
    });
    expect(await repositorio.obterOuCriar(BIA, CRIADA_BIA)).toMatchObject({
      tenantId: BIA,
      planoId,
      valorMensal: 4900,
    });
  });

  it('o idMercadoPago é único só quando é texto', async () => {
    await repositorio.criarEmTeste(ANA, CRIADA_ANA);
    await repositorio.criarEmTeste(BIA, CRIADA_BIA);
    await modelo.updateOne({ tenantId: ANA }, { idMercadoPago: 'mp-1' });

    await expect(
      modelo.updateOne({ tenantId: BIA }, { idMercadoPago: 'mp-1' }),
    ).rejects.toMatchObject({ code: 11000 });
  });

  it('listarPorLojas traz só as assinaturas gravadas das lojas pedidas', async () => {
    const CIA = tenantIdDe('cccccccccccccccccccccccc');
    await repositorio.obterOuCriar(ANA, CRIADA_ANA);
    await repositorio.obterOuCriar(BIA, CRIADA_BIA);

    const lidas = await repositorio.listarPorLojas([ANA, CIA]);

    expect(lidas.map((a) => a.tenantId)).toEqual([ANA]);
  });

  describe('segunda versão (B47; seções 4.14 e 11.36)', () => {
    const PLANO = {
      planoId: 'cccccccccccccccccccccccc',
      valorMensal: 9900,
      idMercadoPago: 'pre-1',
    };
    const PROXIMA = new Date('2026-12-08T12:00:00.000Z');

    it('documento anterior à segunda versão (sem vencimentoEm) é lido com o vencimento no fim do teste', async () => {
      await modelo.collection.insertOne({
        tenantId: new Types.ObjectId(ANA),
        situacao: 'sem_assinatura',
        fimTeste: new Date('2026-11-08T12:00:00.000Z'),
        planoId: null,
        valorMensal: null,
        proximaCobrancaEm: null,
        idMercadoPago: null,
      });

      expect(
        (await repositorio.obterOuCriar(ANA, CRIADA_ANA)).vencimentoEm,
      ).toEqual(new Date('2026-11-08T12:00:00.000Z'));
    });

    it('gravarPlanoAssinado grava só se o idMercadoPago ainda é o lido, sem mexer no teste nem no vencimento', async () => {
      const lida = await repositorio.obterOuCriar(ANA, CRIADA_ANA);

      expect(await repositorio.gravarPlanoAssinado(ANA, null, PLANO)).toBe(
        true,
      );
      expect(
        await repositorio.gravarPlanoAssinado(ANA, null, {
          ...PLANO,
          idMercadoPago: 'pre-2',
        }),
      ).toBe(false);

      expect(await repositorio.obterOuCriar(ANA, CRIADA_ANA)).toEqual({
        ...lida,
        ...PLANO,
        situacao: 'aguardando_autorizacao',
        proximaCobrancaEm: null,
      });
    });

    it('obterPorIdMercadoPago acha a assinatura de qualquer loja pelo identificador', async () => {
      await repositorio.obterOuCriar(ANA, CRIADA_ANA);
      await repositorio.obterOuCriar(BIA, CRIADA_BIA);
      await repositorio.gravarPlanoAssinado(BIA, null, PLANO);

      expect((await repositorio.obterPorIdMercadoPago('pre-1'))?.tenantId).toBe(
        BIA,
      );
      expect(await repositorio.obterPorIdMercadoPago('pre-9')).toBeNull();
    });

    it('gravarSituacaoMercadoPago só muda a assinatura atual da loja (RNF14)', async () => {
      await repositorio.obterOuCriar(ANA, CRIADA_ANA);
      await repositorio.obterOuCriar(BIA, CRIADA_BIA);
      await repositorio.gravarPlanoAssinado(ANA, null, PLANO);
      const lida = {
        situacao: 'autorizada' as const,
        proximaCobrancaEm: PROXIMA,
      };

      await repositorio.gravarSituacaoMercadoPago(ANA, 'pre-antiga', lida);
      await repositorio.gravarSituacaoMercadoPago(BIA, 'pre-1', lida);
      expect((await repositorio.obterOuCriar(ANA, CRIADA_ANA)).situacao).toBe(
        'aguardando_autorizacao',
      );
      expect((await repositorio.obterOuCriar(BIA, CRIADA_BIA)).situacao).toBe(
        'sem_assinatura',
      );

      await repositorio.gravarSituacaoMercadoPago(ANA, 'pre-1', lida);
      expect(await repositorio.obterOuCriar(ANA, CRIADA_ANA)).toMatchObject(
        lida,
      );
    });

    it('avancarVencimento nunca volta e só muda a loja dela (RNF10, RNF14)', async () => {
      await repositorio.obterOuCriar(ANA, CRIADA_ANA);
      await repositorio.obterOuCriar(BIA, CRIADA_BIA);

      await repositorio.avancarVencimento(ANA, PROXIMA);
      await repositorio.avancarVencimento(
        ANA,
        new Date('2026-11-20T00:00:00.000Z'),
      );
      await repositorio.avancarVencimento(ANA, PROXIMA);

      expect(
        (await repositorio.obterOuCriar(ANA, CRIADA_ANA)).vencimentoEm,
      ).toEqual(PROXIMA);
      expect(
        (await repositorio.obterOuCriar(BIA, CRIADA_BIA)).vencimentoEm,
      ).toEqual(new Date('2026-11-12T08:00:00.000Z'));
    });
  });

  describe('RepositorioCobrancasAssinaturaMongodb (cobrancas_assinatura, seção 4.15)', () => {
    let cobrancas: RepositorioCobrancasAssinatura;
    let modeloCobrancas: Model<DocumentoCobrancaAssinatura>;
    const COBRANCA = {
      tenantId: ANA,
      idCobranca: '7001',
      idAssinatura: 'pre-1',
      valor: 9900,
      cobradaEm: new Date('2026-11-08T12:00:00.000Z'),
    };

    beforeAll(() => {
      cobrancas = modulo.get(REPOSITORIO_COBRANCAS_ASSINATURA, {
        strict: false,
      });
      modeloCobrancas = modulo.get(getModelToken(MODELO_COBRANCAS_ASSINATURA), {
        strict: false,
      });
    });
    beforeEach(async () => {
      await limparColecoes(modulo, MODELO_COBRANCAS_ASSINATURA);
    });

    it('grava a cobrança aprovada com os campos da seção 4.15', async () => {
      expect(await cobrancas.registrar(COBRANCA)).toBe(true);

      const documento = await modeloCobrancas.findOne().lean();
      expect({
        ...documento,
        _id: undefined,
        tenantId: documento?.tenantId.toString(),
      }).toEqual({ ...COBRANCA, _id: undefined });
    });

    it('RNF10: a mesma cobrança 3 vezes, também ao mesmo tempo, grava uma linha só', async () => {
      const resultados = await Promise.all([
        cobrancas.registrar(COBRANCA),
        cobrancas.registrar(COBRANCA),
        cobrancas.registrar(COBRANCA),
      ]);

      expect(resultados.filter(Boolean)).toHaveLength(1);
      expect(await modeloCobrancas.countDocuments()).toBe(1);
    });

    it('outro erro do banco sobe', async () => {
      await expect(
        cobrancas.registrar({ ...COBRANCA, idCobranca: '' }),
      ).rejects.toThrow();
    });
  });
});

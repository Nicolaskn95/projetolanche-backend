import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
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
});

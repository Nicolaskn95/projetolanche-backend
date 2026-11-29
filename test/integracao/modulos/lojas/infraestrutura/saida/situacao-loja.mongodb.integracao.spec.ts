import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

import type { TenantId } from '../../../../../../src/compartilhado/tenant/tenant-id';
import {
  REPOSITORIO_LOJAS,
  type RepositorioLojas,
} from '../../../../../../src/modulos/lojas/aplicacao/portas/repositorio-lojas.porta';
import {
  SITUACAO_LOJA,
  type ConsultaSituacaoLoja,
} from '../../../../../../src/modulos/lojas/aplicacao/portas/situacao-loja.porta';
import { novaLoja } from '../../../../../../src/modulos/lojas/dominio/loja';
import {
  MODELO_LOJAS,
  type DocumentoLoja,
} from '../../../../../../src/modulos/lojas/infraestrutura/saida/lojas.esquema';
import { LojasModule } from '../../../../../../src/modulos/lojas/lojas.module';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../../apoio/modulo-banco-teste';

describe('SituacaoLojaMongodb (MongoDB de teste; RF15, RF32)', () => {
  let modulo: TestingModule;
  let situacao: ConsultaSituacaoLoja;
  let lojas: RepositorioLojas;
  let modelo: Model<DocumentoLoja>;

  const criar = (slug: string) => lojas.inserir(novaLoja({ nome: slug, slug }));

  beforeAll(async () => {
    modulo = await compilarComBanco(LojasModule);
    situacao = modulo.get(SITUACAO_LOJA, { strict: false });
    lojas = modulo.get(REPOSITORIO_LOJAS, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_LOJAS), { strict: false });
  });
  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_LOJAS);
  });
  afterAll(async () => {
    await modulo.close();
  });

  it('obter devolve a situação, o bloqueio manual e quando a loja foi criada', async () => {
    const ana = await criar('ana');
    await modelo.updateOne(
      { _id: ana.id },
      { situacao: 'ativa', bloqueadaPeloSuperAdmin: true },
    );

    expect(await situacao.obter(ana.id)).toEqual({
      situacao: 'ativa',
      bloqueadaPeloSuperAdmin: true,
      criadoEm: ana.criadoEm,
    });
  });

  it('loja sem o campo de bloqueio (anterior à etapa 6) é lida como não bloqueada', async () => {
    const ana = await criar('ana');
    await modelo.collection.updateOne(
      { _id: modelo.hydrate({ _id: ana.id })._id },
      { $unset: { bloqueadaPeloSuperAdmin: '' } },
    );

    expect(await situacao.obter(ana.id)).toMatchObject({
      situacao: 'teste',
      bloqueadaPeloSuperAdmin: false,
    });
  });

  it('obter devolve null para loja que não existe', async () => {
    expect(
      await situacao.obter('ffffffffffffffffffffffff' as TenantId),
    ).toBeNull();
  });

  it('listarParaVarredura lê em páginas, em ordem crescente de identificador', async () => {
    const criadas = [await criar('a'), await criar('b'), await criar('c')];

    const primeira = await situacao.listarParaVarredura(null, 2);
    const segunda = await situacao.listarParaVarredura(primeira[1].tenantId, 2);

    expect(primeira.map((l) => l.tenantId)).toEqual([
      criadas[0].id,
      criadas[1].id,
    ]);
    expect(segunda).toEqual([
      { tenantId: criadas[2].id, criadoEm: criadas[2].criadoEm },
    ]);
  });

  describe('gravarSituacao (B48, seção 11.37)', () => {
    it('grava a nova situação só se a gravada ainda é a lida, e só na loja do tenantId (RNF14)', async () => {
      const ana = await criar('ana');
      const bia = await criar('bia');

      expect(
        await situacao.gravarSituacao(ana.id, 'teste', 'inadimplente'),
      ).toBe(true);
      expect(await situacao.gravarSituacao(ana.id, 'teste', 'ativa')).toBe(
        false,
      );

      expect((await situacao.obter(ana.id))?.situacao).toBe('inadimplente');
      expect((await situacao.obter(bia.id))?.situacao).toBe('teste');
    });
  });

  describe('gravarBloqueioManual (B50, RF14, E6-1 (a))', () => {
    it('liga e desliga o bloqueio só da loja pedida, sem mexer na situação, e repetir não muda nada', async () => {
      const ana = await criar('ana');
      const bia = await criar('bia');

      expect(await situacao.gravarBloqueioManual(ana.id, true)).toBe(true);
      expect(await situacao.gravarBloqueioManual(ana.id, true)).toBe(true);

      expect(await situacao.obter(ana.id)).toEqual(
        expect.objectContaining({
          situacao: 'teste',
          bloqueadaPeloSuperAdmin: true,
        }),
      );
      expect((await situacao.obter(bia.id))?.bloqueadaPeloSuperAdmin).toBe(
        false,
      );

      await situacao.gravarBloqueioManual(ana.id, false);
      expect((await situacao.obter(ana.id))?.bloqueadaPeloSuperAdmin).toBe(
        false,
      );
    });

    it('devolve false para loja inexistente', async () => {
      expect(
        await situacao.gravarBloqueioManual(
          'ffffffffffffffffffffffff' as TenantId,
          true,
        ),
      ).toBe(false);
    });
  });
});

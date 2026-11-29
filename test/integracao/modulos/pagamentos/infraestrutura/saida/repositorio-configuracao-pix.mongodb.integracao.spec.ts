import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

import { CriptografiaModule } from '../../../../../../src/compartilhado/criptografia/criptografia.module';
import {
  REPOSITORIO_CONFIGURACAO_PIX,
  type RepositorioConfiguracaoPix,
} from '../../../../../../src/modulos/pagamentos/aplicacao/portas/repositorio-configuracao-pix.porta';
import {
  MODELO_CONFIGURACOES_PLATAFORMA,
  type DocumentoConfiguracaoPlataforma,
} from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/configuracoes-plataforma.esquema';
import { PagamentosModule } from '../../../../../../src/modulos/pagamentos/pagamentos.module';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../../apoio/modulo-banco-teste';

describe('RepositorioConfiguracaoPixMongodb (MongoDB de teste; banco 4.15)', () => {
  let modulo: TestingModule;
  let repositorio: RepositorioConfiguracaoPix;
  let modelo: Model<DocumentoConfiguracaoPlataforma>;

  beforeAll(async () => {
    modulo = await compilarComBanco(CriptografiaModule, PagamentosModule);
    repositorio = modulo.get(REPOSITORIO_CONFIGURACAO_PIX, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_CONFIGURACOES_PLATAFORMA), {
      strict: false,
    });
  });

  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_CONFIGURACOES_PLATAFORMA);
  });

  afterAll(async () => {
    await modulo.close();
  });

  it('sem documento, devolve null', async () => {
    expect(await repositorio.obter()).toBeNull();
  });

  it('grava o documento único da chave pix, sem tenantId, e o lê de volta', async () => {
    await repositorio.salvar({ ativo: false, provedor: 'mercado_pago' });

    expect(await repositorio.obter()).toEqual({
      ativo: false,
      provedor: 'mercado_pago',
    });
    const gravado = await modelo.findOne().lean();
    expect(gravado).toMatchObject({ chave: 'pix', ativo: false });
    expect(gravado?.atualizadoEm).toBeInstanceOf(Date);
    expect(gravado).not.toHaveProperty('tenantId');
  });

  it('gravar de novo atualiza o mesmo documento (upsert pela chave)', async () => {
    await repositorio.salvar({ ativo: false, provedor: 'mercado_pago' });
    await repositorio.salvar({ ativo: true, provedor: 'mercado_pago' });

    expect(await modelo.countDocuments()).toBe(1);
    expect((await repositorio.obter())?.ativo).toBe(true);
  });

  it('o índice único da chave recusa um segundo documento', async () => {
    await modelo.init();
    await modelo.create({
      chave: 'pix',
      ativo: true,
      provedor: 'mercado_pago',
      atualizadoEm: new Date(),
    });

    await expect(
      modelo.create({
        chave: 'pix',
        ativo: false,
        provedor: 'mercado_pago',
        atualizadoEm: new Date(),
      }),
    ).rejects.toThrow(/duplicate key/);
  });
});

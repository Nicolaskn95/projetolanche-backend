import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import {
  REPOSITORIO_LOJAS,
  type RepositorioLojas,
} from '../../../../../../src/modulos/lojas/aplicacao/portas/repositorio-lojas.porta';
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

describe('RepositorioLojasMongodb (MongoDB de teste)', () => {
  let modulo: TestingModule;
  let repositorio: RepositorioLojas;
  let modelo: Model<DocumentoLoja>;

  beforeAll(async () => {
    modulo = await compilarComBanco(LojasModule);
    repositorio = modulo.get(REPOSITORIO_LOJAS, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_LOJAS), { strict: false });
  });

  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_LOJAS);
  });

  afterAll(async () => {
    await modulo.close();
  });

  it('grava a loja nova com os padrões dos campos das etapas seguintes e a lê de volta', async () => {
    const criada = await repositorio.inserir(
      novaLoja({ nome: 'Lanche do Zé', slug: 'lanche-do-ze' }),
    );

    expect(await repositorio.buscarPorId(criada.id)).toEqual(criada);
    const gravada = await modelo.findById(criada.id).lean();
    expect(gravada).toMatchObject({
      nome: 'Lanche do Zé',
      slug: 'lanche-do-ze',
      situacao: 'teste',
      corPrincipal: '#C2410C',
      logoChave: null,
      telefone: null,
      endereco: null,
      pausada: false,
      pedidoMinimo: 0,
      tempoEstimadoEntregaMinutos: null,
      tempoEstimadoRetiradaMinutos: null,
      mercadoPago: null,
      whatsapp: { instancia: null, situacao: 'desconectado', numero: null },
      motivoBloqueio: null,
      horarios: novaLoja({ nome: 'x', slug: 'x' }).horarios,
    });
    expect(gravada?.criadoEm).toBeInstanceOf(Date);
    expect(gravada?.whatsapp.atualizadoEm).toBeInstanceOf(Date);
  });

  it('responde SLUG_INDISPONIVEL quando o slug já é de outra loja', async () => {
    await repositorio.inserir(novaLoja({ nome: 'Primeira', slug: 'ze' }));

    await expect(
      repositorio.inserir(novaLoja({ nome: 'Segunda', slug: 'ze' })),
    ).rejects.toMatchObject({ codigo: 'SLUG_INDISPONIVEL' });
    expect(await modelo.countDocuments()).toBe(1);
  });

  it('isolamento (RNF14): o tenantId de uma loja nunca lê a outra', async () => {
    const primeira = await repositorio.inserir(
      novaLoja({ nome: 'Primeira', slug: 'primeira' }),
    );
    const segunda = await repositorio.inserir(
      novaLoja({ nome: 'Segunda', slug: 'segunda' }),
    );

    expect((await repositorio.buscarPorId(primeira.id))?.nome).toBe('Primeira');
    expect((await repositorio.buscarPorId(segunda.id))?.nome).toBe('Segunda');
    expect(
      await repositorio.buscarPorId(tenantIdDe('ffffffffffffffffffffffff')),
    ).toBeNull();
  });
});

import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { montarCursor } from '../../../../../../src/compartilhado/paginacao/cursor';
import {
  LOJAS_PARA_ADMINISTRACAO,
  type LojasParaAdministracao,
} from '../../../../../../src/modulos/lojas/aplicacao/portas/lojas-para-administracao.porta';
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

describe('LojasParaAdministracaoMongodb (MongoDB de teste; RF14)', () => {
  let modulo: TestingModule;
  let lojas: LojasParaAdministracao;
  let modelo: Model<DocumentoLoja>;

  async function criar(slug: string, criadoEm: Date, extras: object = {}) {
    const { insertedId } = await modelo.collection.insertOne({
      ...novaLoja({ nome: slug, slug }),
      criadoEm,
      atualizadoEm: criadoEm,
      ...extras,
    });
    return insertedId.toString();
  }

  beforeAll(async () => {
    modulo = await compilarComBanco(LojasModule);
    lojas = modulo.get(LOJAS_PARA_ADMINISTRACAO, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_LOJAS), { strict: false });
  });
  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_LOJAS);
  });
  afterAll(async () => {
    await modulo.close();
  });

  it('lista todas as lojas, da criada mais recentemente para a mais antiga, com a situação e o bloqueio', async () => {
    const velha = await criar('velha', new Date('2026-11-01T12:00:00.000Z'));
    const nova = await criar('nova', new Date('2026-11-10T12:00:00.000Z'), {
      situacao: 'ativa',
      bloqueadaPeloSuperAdmin: true,
    });

    expect(await lojas.listarPagina(null, 10)).toEqual([
      {
        tenantId: nova,
        nome: 'nova',
        slug: 'nova',
        criadoEm: new Date('2026-11-10T12:00:00.000Z'),
        situacao: 'ativa',
        bloqueadaPeloSuperAdmin: true,
      },
      expect.objectContaining({
        tenantId: velha,
        situacao: 'teste',
        bloqueadaPeloSuperAdmin: false,
      }),
    ]);
  });

  it('obtém uma loja pelo tenantId, com a situação e o bloqueio, e devolve null se não existe', async () => {
    await criar('outra', new Date('2026-11-01T12:00:00.000Z'));
    const id = await criar('alvo', new Date('2026-11-10T12:00:00.000Z'), {
      bloqueadaPeloSuperAdmin: true,
    });

    expect(await lojas.obter(tenantIdDe(id))).toEqual({
      tenantId: id,
      nome: 'alvo',
      slug: 'alvo',
      criadoEm: new Date('2026-11-10T12:00:00.000Z'),
      situacao: 'teste',
      bloqueadaPeloSuperAdmin: true,
    });
    expect(await lojas.obter(tenantIdDe('f'.repeat(24)))).toBeNull();
  });

  it('com mesmo criadoEm, o _id desempata, e a posição não repete nem pula loja', async () => {
    const instante = new Date('2026-11-01T12:00:00.000Z');
    const ids: string[] = [];
    for (const slug of ['a', 'b', 'c', 'd']) {
      ids.push(await criar(slug, instante));
    }
    const esperado = [...ids].sort().reverse();

    const primeira = await lojas.listarPagina(null, 2);
    const segunda = await lojas.listarPagina(
      { data: instante, id: primeira[1].tenantId },
      2,
    );

    expect([...primeira, ...segunda].map((l) => l.tenantId)).toEqual(esperado);
    expect(montarCursor({ data: instante, id: esperado[0] })).toEqual(
      expect.any(String),
    );
  });

  it('o índice { criadoEm: -1, _id: -1 } existe', async () => {
    const indices = await modelo.collection.indexes();

    expect(indices.map((i) => i.key)).toContainEqual({ criadoEm: -1, _id: -1 });
  });

  it('conta as lojas por situação, com as quatro chaves mesmo sem loja, e lista os ids de uma situação', async () => {
    expect(await lojas.contarPorSituacao()).toEqual({
      teste: 0,
      ativa: 0,
      inadimplente: 0,
      bloqueada: 0,
    });
    const agora = new Date('2026-11-01T12:00:00.000Z');
    const a1 = await criar('a1', agora, { situacao: 'ativa' });
    const a2 = await criar('a2', agora, { situacao: 'ativa' });
    await criar('t1', agora);
    await criar('b1', agora, { situacao: 'bloqueada' });
    await criar('b2', agora, { situacao: 'bloqueada' });
    await criar('b3', agora, { situacao: 'bloqueada' });

    expect(await lojas.contarPorSituacao()).toEqual({
      teste: 1,
      ativa: 2,
      inadimplente: 0,
      bloqueada: 3,
    });
    expect([...(await lojas.listarIdsPorSituacao('ativa'))].sort()).toEqual(
      [a1, a2].sort(),
    );
    expect(await lojas.listarIdsPorSituacao('inadimplente')).toEqual([]);
  });

  it('o índice { situacao: 1 } existe', async () => {
    const indices = await modelo.collection.indexes();

    expect(indices.map((i) => i.key)).toContainEqual({ situacao: 1 });
  });
});

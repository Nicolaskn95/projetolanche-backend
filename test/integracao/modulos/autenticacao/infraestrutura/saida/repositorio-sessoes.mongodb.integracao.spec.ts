import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { TempoModule } from '../../../../../../src/compartilhado/tempo/tempo.module';
import {
  REPOSITORIO_SESSOES,
  type RepositorioSessoes,
} from '../../../../../../src/modulos/autenticacao/aplicacao/portas/repositorio-sessoes.porta';
import { AutenticacaoModule } from '../../../../../../src/modulos/autenticacao/autenticacao.module';
import {
  MODELO_SESSOES,
  type DocumentoSessao,
} from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/sessoes.esquema';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../../apoio/modulo-banco-teste';

const sessao = {
  usuarioId: '0000000000000000000000aa',
  tenantId: tenantIdDe('65a1b2c3d4e5f60718293a4b'),
  tokenHash: 'a'.repeat(64),
  ultimoUsoEm: new Date('2026-11-14T22:30:00.000Z'),
  expiraEm: new Date('2026-12-14T22:30:00.000Z'),
};

describe('RepositorioSessoesMongodb (MongoDB de teste)', () => {
  let modulo: TestingModule;
  let repositorio: RepositorioSessoes;
  let modelo: Model<DocumentoSessao>;

  beforeAll(async () => {
    modulo = await compilarComBanco(TempoModule, AutenticacaoModule);
    repositorio = modulo.get(REPOSITORIO_SESSOES, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_SESSOES), { strict: false });
  });

  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_SESSOES);
  });

  afterAll(async () => {
    await modulo.close();
  });

  it('grava a sessão com os identificadores como ObjectId', async () => {
    await repositorio.criar(sessao);

    const [gravada] = await modelo.find().lean();
    expect(gravada.usuarioId.toHexString()).toBe(sessao.usuarioId);
    expect(gravada.tenantId?.toHexString()).toBe(sessao.tenantId);
    expect(gravada).toMatchObject({
      tokenHash: sessao.tokenHash,
      ultimoUsoEm: sessao.ultimoUsoEm,
      expiraEm: sessao.expiraEm,
    });
  });

  it('grava a sessão do Super Admin sem tenantId', async () => {
    await repositorio.criar({ ...sessao, tenantId: null });

    expect((await modelo.findOne().lean())?.tenantId).toBeNull();
  });

  it('tem os índices da seção 4.15: tokenHash único, usuarioId e TTL em expiraEm', async () => {
    const indices = await modelo.collection.indexes();

    expect(indices).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: { tokenHash: 1 }, unique: true }),
        expect.objectContaining({ key: { usuarioId: 1 } }),
        expect.objectContaining({
          key: { expiraEm: 1 },
          expireAfterSeconds: 0,
        }),
      ]),
    );
    await repositorio.criar(sessao);
    await expect(repositorio.criar(sessao)).rejects.toMatchObject({
      code: 11000,
    });
  });

  it('encontra a sessão pelo hash do token, com os identificadores em texto', async () => {
    await repositorio.criar(sessao);
    await repositorio.criar({ ...sessao, tokenHash: 'b'.repeat(64) });

    expect(await repositorio.buscarPorTokenHash(sessao.tokenHash)).toEqual(
      sessao,
    );
  });

  it('lê a sessão do Super Admin com tenantId null', async () => {
    await repositorio.criar({ ...sessao, tenantId: null });

    expect(
      (await repositorio.buscarPorTokenHash(sessao.tokenHash))?.tenantId,
    ).toBeNull();
  });

  it('devolve null ao hash sem sessão', async () => {
    expect(await repositorio.buscarPorTokenHash('c'.repeat(64))).toBeNull();
  });

  it('prorroga só a sessão do hash informado', async () => {
    const outra = { ...sessao, tokenHash: 'b'.repeat(64) };
    await repositorio.criar(sessao);
    await repositorio.criar(outra);
    const prazo = {
      ultimoUsoEm: new Date('2026-11-20T10:00:00.000Z'),
      expiraEm: new Date('2026-12-20T10:00:00.000Z'),
    };

    await repositorio.prorrogarPorTokenHash(sessao.tokenHash, prazo);

    expect(await repositorio.buscarPorTokenHash(sessao.tokenHash)).toEqual({
      ...sessao,
      ...prazo,
    });
    expect(await repositorio.buscarPorTokenHash(outra.tokenHash)).toEqual(
      outra,
    );
  });

  it('revoga só a sessão do hash informado, e não falha sem sessão', async () => {
    await repositorio.criar(sessao);
    await repositorio.criar({ ...sessao, tokenHash: 'b'.repeat(64) });

    await repositorio.revogarPorTokenHash(sessao.tokenHash);
    await repositorio.revogarPorTokenHash('c'.repeat(64));

    expect(await repositorio.buscarPorTokenHash(sessao.tokenHash)).toBeNull();
    expect(await modelo.countDocuments()).toBe(1);
  });

  it('revoga todas as sessões do usuário, e só as dele', async () => {
    const outroUsuario = {
      ...sessao,
      usuarioId: '0000000000000000000000bb',
      tokenHash: 'c'.repeat(64),
    };
    await repositorio.criar(sessao);
    await repositorio.criar({ ...sessao, tokenHash: 'b'.repeat(64) });
    await repositorio.criar(outroUsuario);

    await repositorio.revogarTodasDoUsuario(sessao.usuarioId);

    expect(
      await repositorio.buscarPorTokenHash(outroUsuario.tokenHash),
    ).toEqual(outroUsuario);
    expect(await modelo.countDocuments()).toBe(1);
  });
});

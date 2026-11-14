import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { TempoModule } from '../../../../../../src/compartilhado/tempo/tempo.module';
import {
  REPOSITORIO_TOKENS_REDEFINICAO,
  type RepositorioTokensRedefinicao,
} from '../../../../../../src/modulos/autenticacao/aplicacao/portas/repositorio-tokens-redefinicao.porta';
import { AutenticacaoModule } from '../../../../../../src/modulos/autenticacao/autenticacao.module';
import {
  MODELO_TOKENS_REDEFINICAO,
  type DocumentoTokenRedefinicao,
} from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/tokens-redefinicao-senha.esquema';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../../apoio/modulo-banco-teste';

const token = {
  usuarioId: '0000000000000000000000aa',
  tenantId: tenantIdDe('65a1b2c3d4e5f60718293a4b'),
  tokenHash: 'a'.repeat(64),
  expiraEm: new Date('2026-11-14T23:30:00.000Z'),
  usadoEm: null,
};
const usadoEm = new Date('2026-11-14T22:45:00.000Z');

describe('RepositorioTokensRedefinicaoMongodb (MongoDB de teste)', () => {
  let modulo: TestingModule;
  let repositorio: RepositorioTokensRedefinicao;
  let modelo: Model<DocumentoTokenRedefinicao>;

  beforeAll(async () => {
    modulo = await compilarComBanco(TempoModule, AutenticacaoModule);
    repositorio = modulo.get(REPOSITORIO_TOKENS_REDEFINICAO, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_TOKENS_REDEFINICAO), {
      strict: false,
    });
  });

  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_TOKENS_REDEFINICAO);
  });

  afterAll(async () => {
    await modulo.close();
  });

  it('grava em tokens_redefinicao_senha, com os identificadores como ObjectId', async () => {
    await repositorio.criar(token);

    expect(modelo.collection.collectionName).toBe('tokens_redefinicao_senha');
    const [gravado] = await modelo.find().lean();
    expect(gravado.usuarioId.toHexString()).toBe(token.usuarioId);
    expect(gravado.tenantId?.toHexString()).toBe(token.tenantId);
    expect(gravado).toMatchObject({
      tokenHash: token.tokenHash,
      expiraEm: token.expiraEm,
      usadoEm: null,
    });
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
  });

  it('encontra o token pelo hash, com os identificadores em texto', async () => {
    await repositorio.criar(token);
    await repositorio.criar({ ...token, tokenHash: 'b'.repeat(64) });

    expect(await repositorio.buscarPorTokenHash(token.tokenHash)).toEqual(
      token,
    );
    expect(await repositorio.buscarPorTokenHash('c'.repeat(64))).toBeNull();
  });

  it('lê o token do Super Admin com tenantId null', async () => {
    await repositorio.criar({ ...token, tenantId: null });

    expect(
      (await repositorio.buscarPorTokenHash(token.tokenHash))?.tenantId,
    ).toBeNull();
  });

  it('registra o uso uma única vez', async () => {
    await repositorio.criar(token);

    expect(await repositorio.registrarUso({ ...token, usadoEm })).toBe(true);
    expect(await repositorio.registrarUso({ ...token, usadoEm })).toBe(false);
    expect(await repositorio.buscarPorTokenHash(token.tokenHash)).toEqual({
      ...token,
      usadoEm,
    });
  });

  it('com dois usos ao mesmo tempo, só um é registrado', async () => {
    await repositorio.criar(token);

    const resultados = await Promise.all(
      Array.from({ length: 5 }, () =>
        repositorio.registrarUso({ ...token, usadoEm }),
      ),
    );

    expect(resultados.filter(Boolean)).toHaveLength(1);
  });

  it('não registra uso de token inexistente', async () => {
    expect(await repositorio.registrarUso({ ...token, usadoEm })).toBe(false);
  });
});

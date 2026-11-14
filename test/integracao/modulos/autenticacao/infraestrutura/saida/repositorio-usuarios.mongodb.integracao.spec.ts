import { getModelToken } from '@nestjs/mongoose';
import type { TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import {
  REPOSITORIO_USUARIOS,
  type RepositorioUsuarios,
} from '../../../../../../src/modulos/autenticacao/aplicacao/portas/repositorio-usuarios.porta';
import { AutenticacaoModule } from '../../../../../../src/modulos/autenticacao/autenticacao.module';
import { normalizarEmail } from '../../../../../../src/modulos/autenticacao/dominio/usuario';
import {
  MODELO_USUARIOS,
  type DocumentoUsuario,
} from '../../../../../../src/modulos/autenticacao/infraestrutura/saida/usuarios.esquema';
import { TempoModule } from '../../../../../../src/compartilhado/tempo/tempo.module';
import {
  compilarComBanco,
  limparColecoes,
} from '../../../../../apoio/modulo-banco-teste';

const TENANT = tenantIdDe('65a1b2c3d4e5f60718293a4b');
const lojista = {
  nome: 'Ana',
  email: normalizarEmail('ana@exemplo.com'),
  senhaHash: '$argon2id$hash',
  papel: 'lojista',
  tenantId: TENANT,
} as const;

describe('RepositorioUsuariosMongodb (MongoDB de teste)', () => {
  let modulo: TestingModule;
  let repositorio: RepositorioUsuarios;
  let modelo: Model<DocumentoUsuario>;

  beforeAll(async () => {
    modulo = await compilarComBanco(TempoModule, AutenticacaoModule);
    repositorio = modulo.get(REPOSITORIO_USUARIOS, { strict: false });
    modelo = modulo.get(getModelToken(MODELO_USUARIOS), { strict: false });
  });

  beforeEach(async () => {
    await limparColecoes(modulo, MODELO_USUARIOS);
  });

  afterAll(async () => {
    await modulo.close();
  });

  it('grava o lojista com o tenantId como ObjectId e o encontra pelo e-mail', async () => {
    const criado = await repositorio.inserirLojista(lojista);

    expect(await repositorio.buscarPorEmail(lojista.email)).toEqual(criado);
    expect(criado).toMatchObject(lojista);
    expect(criado.id).toMatch(/^[0-9a-f]{24}$/);
    const gravado = await modelo.findById(criado.id).lean();
    expect(gravado?.tenantId?.toHexString()).toBe(TENANT);
    expect(gravado?.criadoEm).toBeInstanceOf(Date);
  });

  it('responde EMAIL_JA_CADASTRADO ao e-mail já usado, mesmo em outra loja', async () => {
    await repositorio.inserirLojista(lojista);

    await expect(
      repositorio.inserirLojista({
        ...lojista,
        tenantId: tenantIdDe('ffffffffffffffffffffffff'),
      }),
    ).rejects.toMatchObject({ codigo: 'EMAIL_JA_CADASTRADO' });
    expect(await modelo.countDocuments()).toBe(1);
  });

  it('lê o Super Admin, que não tem tenantId', async () => {
    await modelo.create({
      nome: 'Root',
      email: 'root@exemplo.com',
      senhaHash: 'h',
      papel: 'super_admin',
    });

    expect(
      await repositorio.buscarPorEmail(normalizarEmail('root@exemplo.com')),
    ).toMatchObject({
      nome: 'Root',
      email: 'root@exemplo.com',
      senhaHash: 'h',
      papel: 'super_admin',
    });
  });

  it('devolve null ao e-mail sem conta', async () => {
    expect(
      await repositorio.buscarPorEmail(normalizarEmail('ninguem@exemplo.com')),
    ).toBeNull();
  });

  it('encontra o usuário pelo _id, como a renovação da sessão faz', async () => {
    const criado = await repositorio.inserirLojista(lojista);

    expect(await repositorio.buscarPorId(criado.id)).toEqual(criado);
  });

  it('devolve null ao _id sem usuário', async () => {
    expect(
      await repositorio.buscarPorId('ffffffffffffffffffffffff'),
    ).toBeNull();
  });
});

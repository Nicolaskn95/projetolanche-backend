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

  it('RF14: existeSuperAdmin só é verdadeiro com um super_admin gravado, e ele não tem tenantId', async () => {
    expect(await repositorio.existeSuperAdmin()).toBe(false);
    await repositorio.inserirLojista(lojista);
    expect(await repositorio.existeSuperAdmin()).toBe(false);

    const criado = await repositorio.inserirSuperAdmin({
      papel: 'super_admin',
      nome: 'Super Admin',
      email: normalizarEmail('dono@plataforma.com'),
      senhaHash: '$argon2id$hash',
    });

    expect(await repositorio.existeSuperAdmin()).toBe(true);
    expect((await modelo.findById(criado.id).lean())?.tenantId).toBeUndefined();
  });

  it('inserirSuperAdmin com e-mail de lojista: EMAIL_JA_CADASTRADO', async () => {
    await repositorio.inserirLojista(lojista);

    await expect(
      repositorio.inserirSuperAdmin({
        papel: 'super_admin',
        nome: 'Super Admin',
        email: lojista.email,
        senhaHash: 'h',
      }),
    ).rejects.toMatchObject({ codigo: 'EMAIL_JA_CADASTRADO' });
    expect(await modelo.countDocuments()).toBe(1);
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

  describe('atualizarSenha', () => {
    it('troca o hash da senha do lojista da loja informada', async () => {
      const criado = await repositorio.inserirLojista(lojista);

      await repositorio.atualizarSenha(criado.id, TENANT, '$argon2id$novo');

      expect((await repositorio.buscarPorId(criado.id))?.senhaHash).toBe(
        '$argon2id$novo',
      );
    });

    it('isolamento (RNF14): com o tenantId de outra loja, não altera nada', async () => {
      const criado = await repositorio.inserirLojista(lojista);

      await repositorio.atualizarSenha(
        criado.id,
        tenantIdDe('65a1b2c3d4e5f60718293a4c'),
        '$argon2id$novo',
      );
      await repositorio.atualizarSenha(criado.id, null, '$argon2id$novo');

      expect((await repositorio.buscarPorId(criado.id))?.senhaHash).toBe(
        lojista.senhaHash,
      );
    });

    it('troca a senha do Super Admin, que não tem tenantId', async () => {
      const root = await modelo.create({
        nome: 'Root',
        email: 'root@exemplo.com',
        senhaHash: 'h',
        papel: 'super_admin',
      });

      await repositorio.atualizarSenha(root.id, null, '$argon2id$novo');

      expect((await repositorio.buscarPorId(root.id))?.senhaHash).toBe(
        '$argon2id$novo',
      );
    });
  });

  it('RF14, RNF14: listarPorLojas traz só os lojistas das lojas pedidas, e nunca o Super Admin', async () => {
    const outra = tenantIdDe('ffffffffffffffffffffffff');
    await repositorio.inserirLojista(lojista);
    await repositorio.inserirLojista({
      ...lojista,
      nome: 'Beto',
      email: normalizarEmail('beto@exemplo.com'),
      tenantId: outra,
    });
    await repositorio.inserirSuperAdmin({
      nome: 'Root',
      email: normalizarEmail('root@exemplo.com'),
      senhaHash: 'h',
      papel: 'super_admin',
    });

    expect(await repositorio.listarPorLojas([TENANT])).toEqual([
      { tenantId: TENANT, nome: 'Ana', email: 'ana@exemplo.com' },
    ]);
    expect(await repositorio.listarPorLojas([])).toEqual([]);
  });
});

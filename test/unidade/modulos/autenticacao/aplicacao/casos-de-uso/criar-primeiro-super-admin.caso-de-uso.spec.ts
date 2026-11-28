import { CriarPrimeiroSuperAdmin } from '../../../../../../src/modulos/autenticacao/aplicacao/casos-de-uso/criar-primeiro-super-admin.caso-de-uso';
import { HashSenhaFalso } from '../../../../../apoio/hash-senha.falso';
import { RepositorioUsuariosMemoria } from '../../../../../apoio/repositorio-usuarios.memoria';
import { normalizarEmail } from '../../../../../../src/modulos/autenticacao/dominio/usuario';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';

const ID_LOJA = '64b7f0c2a1b2c3d4e5f60718';

describe('CriarPrimeiroSuperAdmin', () => {
  let usuarios: RepositorioUsuariosMemoria;
  let caso: CriarPrimeiroSuperAdmin;

  beforeEach(() => {
    usuarios = new RepositorioUsuariosMemoria();
    caso = new CriarPrimeiroSuperAdmin(usuarios, new HashSenhaFalso());
  });

  it('RF14: sem Super Admin, cria o usuário sem tenantId, com e-mail em minúsculas e senha em hash', async () => {
    const resultado = await caso.executar({
      email: 'Dono@Plataforma.com',
      senha: 'senha-forte-123',
    });

    expect(resultado).toBe('criado');
    expect(usuarios.usuarios).toEqual([
      {
        id: expect.any(String) as string,
        papel: 'super_admin',
        nome: 'Super Admin',
        email: 'dono@plataforma.com',
        senhaHash: 'hash:senha-forte-123',
      },
    ]);
  });

  it('já existe Super Admin: não muda nada, nem com outro e-mail', async () => {
    await caso.executar({
      email: 'dono@plataforma.com',
      senha: 'senha-forte-123',
    });

    const resultado = await caso.executar({
      email: 'outro@plataforma.com',
      senha: 'outra-senha-123',
    });

    expect(resultado).toBe('ja_existia');
    expect(usuarios.usuarios).toHaveLength(1);
    expect(usuarios.usuarios[0].email).toBe('dono@plataforma.com');
  });

  it('e-mail que já é de lojista: recusa e não grava', async () => {
    await usuarios.inserirLojista({
      papel: 'lojista',
      nome: 'Ana',
      email: normalizarEmail('ana@exemplo.com'),
      senhaHash: 'hash:x',
      tenantId: tenantIdDe(ID_LOJA),
    });

    await expect(
      caso.executar({ email: 'ANA@exemplo.com', senha: 'senha-forte-123' }),
    ).rejects.toMatchObject({ codigo: 'EMAIL_JA_CADASTRADO' });
    expect(usuarios.usuarios).toHaveLength(1);
  });
});

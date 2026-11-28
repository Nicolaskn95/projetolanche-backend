import { CriarPrimeiroSuperAdmin } from '../../../../../../src/modulos/autenticacao/aplicacao/casos-de-uso/criar-primeiro-super-admin.caso-de-uso';
import { normalizarEmail } from '../../../../../../src/modulos/autenticacao/dominio/usuario';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { executarComandoCriarSuperAdmin } from '../../../../../../src/modulos/autenticacao/infraestrutura/entrada/comando-criar-super-admin';
import { HashSenhaFalso } from '../../../../../apoio/hash-senha.falso';
import { RepositorioUsuariosMemoria } from '../../../../../apoio/repositorio-usuarios.memoria';

const SENHA = 'senha-secreta-123';

describe('executarComandoCriarSuperAdmin', () => {
  let usuarios: RepositorioUsuariosMemoria;
  let caso: CriarPrimeiroSuperAdmin;
  let saida: string[];
  const escrever = (texto: string) => saida.push(texto);

  beforeEach(() => {
    usuarios = new RepositorioUsuariosMemoria();
    caso = new CriarPrimeiroSuperAdmin(usuarios, new HashSenhaFalso());
    saida = [];
  });

  const ambiente = (extra: Record<string, string | undefined> = {}) => ({
    SUPER_ADMIN_EMAIL: 'dono@plataforma.com',
    SUPER_ADMIN_SENHA: SENHA,
    ...extra,
  });

  it('RF14: cria e termina com código 0, sem mostrar a senha', async () => {
    const codigo = await executarComandoCriarSuperAdmin(
      ambiente(),
      caso,
      escrever,
    );

    expect(codigo).toBe(0);
    expect(usuarios.usuarios).toHaveLength(1);
    expect(saida.join('\n')).toContain('Super Admin criado');
    expect(saida.join('\n')).not.toContain(SENHA);
  });

  it('rodar de novo diz que já existe, não muda nada e termina com código 0', async () => {
    await executarComandoCriarSuperAdmin(ambiente(), caso, escrever);
    saida = [];

    const codigo = await executarComandoCriarSuperAdmin(
      ambiente(),
      caso,
      escrever,
    );

    expect(codigo).toBe(0);
    expect(saida).toEqual(['Super Admin já existe']);
    expect(usuarios.usuarios).toHaveLength(1);
  });

  it.each([
    ['SUPER_ADMIN_EMAIL', { SUPER_ADMIN_EMAIL: undefined }],
    ['SUPER_ADMIN_EMAIL', { SUPER_ADMIN_EMAIL: 'sem-arroba' }],
    ['SUPER_ADMIN_SENHA', { SUPER_ADMIN_SENHA: undefined }],
    ['SUPER_ADMIN_SENHA', { SUPER_ADMIN_SENHA: 'curta' }],
  ])(
    'variável %s faltando ou inválida: código 1, cita o nome e não grava',
    async (nome, extra) => {
      const codigo = await executarComandoCriarSuperAdmin(
        ambiente(extra),
        caso,
        escrever,
      );

      expect(codigo).toBe(1);
      expect(saida.join('\n')).toContain(nome);
      expect(saida.join('\n')).not.toContain(SENHA);
      expect(saida.join('\n')).not.toContain('curta');
      expect(usuarios.usuarios).toHaveLength(0);
    },
  );

  it('e-mail que já é de lojista: código 1 e nada gravado', async () => {
    await usuarios.inserirLojista({
      papel: 'lojista',
      nome: 'Ana',
      email: normalizarEmail('dono@plataforma.com'),
      senhaHash: 'hash:x',
      tenantId: tenantIdDe('64b7f0c2a1b2c3d4e5f60718'),
    });

    const codigo = await executarComandoCriarSuperAdmin(
      ambiente(),
      caso,
      escrever,
    );

    expect(codigo).toBe(1);
    expect(saida.join('\n')).toContain('SUPER_ADMIN_EMAIL');
    expect(usuarios.usuarios).toHaveLength(1);
  });

  it('erro inesperado do caso de uso não é engolido', async () => {
    jest
      .spyOn(usuarios, 'existeSuperAdmin')
      .mockRejectedValue(new Error('banco fora'));

    await expect(
      executarComandoCriarSuperAdmin(ambiente(), caso, escrever),
    ).rejects.toThrow('banco fora');
  });
});

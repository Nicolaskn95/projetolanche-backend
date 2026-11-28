import { normalizarEmail } from '../../dominio/usuario';
import type { HashSenha } from '../portas/hash-senha.porta';
import type { RepositorioUsuarios } from '../portas/repositorio-usuarios.porta';

export interface CriarPrimeiroSuperAdminEntrada {
  readonly email: string;
  readonly senha: string;
}

/**
 * RF14: cria o primeiro Super Admin (o comando de inicialização). Já existindo algum, não muda
 * nada. E-mail que já é de lojista: EMAIL_JA_CADASTRADO, sem gravar.
 */
export class CriarPrimeiroSuperAdmin {
  constructor(
    private readonly usuarios: RepositorioUsuarios,
    private readonly hashSenha: HashSenha,
  ) {}

  async executar(
    entrada: CriarPrimeiroSuperAdminEntrada,
  ): Promise<'criado' | 'ja_existia'> {
    if (await this.usuarios.existeSuperAdmin()) return 'ja_existia';
    await this.usuarios.inserirSuperAdmin({
      papel: 'super_admin',
      nome: 'Super Admin',
      email: normalizarEmail(entrada.email),
      senhaHash: await this.hashSenha.gerar(entrada.senha),
    });
    return 'criado';
  }
}

import type { EntrarEntrada } from '../../../../contratos';
import type { Lojas } from '../../../lojas/aplicacao/portas/lojas.porta';
import { credenciaisInvalidas } from '../../dominio/erros-autenticacao';
import type { Titular } from '../../dominio/sessao';
import { normalizarEmail, type Usuario } from '../../dominio/usuario';
import type { IniciarSessao, SessaoIniciada } from '../iniciar-sessao';
import type { HashSenha } from '../portas/hash-senha.porta';
import type { RepositorioUsuarios } from '../portas/repositorio-usuarios.porta';

/**
 * RF21: login por e-mail e senha, para lojista e Super Admin. E-mail inexistente, senha errada
 * e lojista sem loja respondem o mesmo CREDENCIAIS_INVALIDAS.
 */
export class Entrar {
  constructor(
    private readonly usuarios: RepositorioUsuarios,
    private readonly lojas: Lojas,
    private readonly hashSenha: HashSenha,
    private readonly iniciarSessao: IniciarSessao,
  ) {}

  async executar(entrada: EntrarEntrada): Promise<SessaoIniciada> {
    const usuario = await this.usuarios.buscarPorEmail(
      normalizarEmail(entrada.email),
    );
    const senhaConfere = await this.hashSenha.conferir(
      entrada.senha,
      usuario === null ? null : usuario.senhaHash,
    );
    if (usuario === null || !senhaConfere) throw credenciaisInvalidas();
    return this.iniciarSessao.executar(await this.titularDe(usuario));
  }

  private async titularDe(usuario: Usuario): Promise<Titular> {
    if (usuario.papel === 'super_admin') return { usuario, loja: null };
    const loja = await this.lojas.obterResumo(usuario.tenantId);
    if (loja === null) throw credenciaisInvalidas();
    return { usuario, loja };
  }
}

import type { EntrarEntrada } from '../../../../contratos';
import type { Lojas } from '../../../lojas/aplicacao/portas/lojas.porta';
import { credenciaisInvalidas } from '../../dominio/erros-autenticacao';
import { normalizarEmail } from '../../dominio/usuario';
import type { IniciarSessao, SessaoIniciada } from '../iniciar-sessao';
import type { HashSenha } from '../portas/hash-senha.porta';
import type { RepositorioUsuarios } from '../portas/repositorio-usuarios.porta';
import { titularDe } from '../titular';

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
    const titular = await titularDe(usuario, this.lojas);
    if (titular === null) throw credenciaisInvalidas();
    return this.iniciarSessao.executar(titular);
  }
}

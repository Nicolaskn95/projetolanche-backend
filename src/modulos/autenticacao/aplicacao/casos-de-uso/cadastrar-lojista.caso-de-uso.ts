import type { CadastrarLojistaEntrada } from '../../../../contratos';
import type { UnidadeTrabalho } from '../../../../compartilhado/banco/unidade-trabalho.porta';
import type { Lojas } from '../../../lojas/aplicacao/portas/lojas.porta';
import type { Titular } from '../../dominio/sessao';
import { normalizarEmail } from '../../dominio/usuario';
import type { IniciarSessao, SessaoIniciada } from '../iniciar-sessao';
import type { HashSenha } from '../portas/hash-senha.porta';
import type { RepositorioUsuarios } from '../portas/repositorio-usuarios.porta';

/**
 * RF21: cria a loja e o lojista dono dela na mesma transação, e já inicia a sessão.
 * Slug já usado: SLUG_INDISPONIVEL; e-mail já usado: EMAIL_JA_CADASTRADO. Em qualquer falha
 * no meio, nem a loja nem o usuário ficam gravados.
 */
export class CadastrarLojista {
  constructor(
    private readonly unidadeTrabalho: UnidadeTrabalho,
    private readonly lojas: Lojas,
    private readonly usuarios: RepositorioUsuarios,
    private readonly hashSenha: HashSenha,
    private readonly iniciarSessao: IniciarSessao,
  ) {}

  async executar(entrada: CadastrarLojistaEntrada): Promise<SessaoIniciada> {
    // O hash é lento; fica fora da transação para não segurá-la aberta.
    const senhaHash = await this.hashSenha.gerar(entrada.senha);
    const titular = await this.unidadeTrabalho.executar(
      async (): Promise<Titular> => {
        const loja = await this.lojas.criar({
          nome: entrada.nomeLoja,
          slug: entrada.slug,
        });
        const usuario = await this.usuarios.inserirLojista({
          nome: entrada.nome,
          email: normalizarEmail(entrada.email),
          senhaHash,
          papel: 'lojista',
          tenantId: loja.id,
        });
        return { usuario, loja };
      },
    );
    return this.iniciarSessao.executar(titular);
  }
}

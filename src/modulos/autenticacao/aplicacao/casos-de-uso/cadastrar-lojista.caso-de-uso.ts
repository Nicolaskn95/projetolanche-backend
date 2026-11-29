import type { CadastrarLojistaEntrada } from '../../../../contratos';
import type { GravarContaLojista } from '../gravar-conta-lojista';
import type { IniciarSessao, SessaoIniciada } from '../iniciar-sessao';
import type { HashSenha } from '../portas/hash-senha.porta';

/**
 * RF21, RF32: cria a loja, o lojista dono dela e a assinatura em teste grátis na mesma transação, e já inicia a sessão.
 * Slug já usado: SLUG_INDISPONIVEL; e-mail já usado: EMAIL_JA_CADASTRADO.
 */
export class CadastrarLojista {
  constructor(
    private readonly gravarConta: GravarContaLojista,
    private readonly hashSenha: HashSenha,
    private readonly iniciarSessao: IniciarSessao,
  ) {}

  async executar(entrada: CadastrarLojistaEntrada): Promise<SessaoIniciada> {
    // O hash é lento; fica fora da transação para não segurá-la aberta.
    const senhaHash = await this.hashSenha.gerar(entrada.senha);
    const titular = await this.gravarConta.executar(entrada, senhaHash);
    return this.iniciarSessao.executar(titular);
  }
}

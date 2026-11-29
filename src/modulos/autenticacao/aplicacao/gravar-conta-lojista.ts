import type { UnidadeTrabalho } from '../../../compartilhado/banco/unidade-trabalho.porta';
import type { AssinaturasParaCadastro } from '../../assinaturas/aplicacao/portas/repositorio-assinaturas.porta';
import type { Lojas } from '../../lojas/aplicacao/portas/lojas.porta';
import type { LojaSessao } from '../../../contratos';
import { normalizarEmail, type UsuarioLojista } from '../dominio/usuario';
import type { RepositorioUsuarios } from './portas/repositorio-usuarios.porta';

export interface ContaGravada {
  readonly usuario: UsuarioLojista;
  readonly loja: LojaSessao;
}

export interface DadosConta {
  readonly nome: string;
  readonly email: string;
  readonly nomeLoja: string;
  readonly slug: string;
}

/**
 * RF21, RF32: a loja, o lojista dono dela e a assinatura em teste grátis, na mesma transação.
 * É o que o cadastro do lojista e a criação de conta pelo Super Admin (RF14) têm em comum.
 * Em qualquer falha no meio, nem a loja nem o usuário nem a assinatura ficam gravados.
 */
export class GravarContaLojista {
  constructor(
    private readonly unidadeTrabalho: UnidadeTrabalho,
    private readonly lojas: Lojas,
    private readonly usuarios: RepositorioUsuarios,
    private readonly assinaturas: AssinaturasParaCadastro,
  ) {}

  executar(dados: DadosConta, senhaHash: string): Promise<ContaGravada> {
    return this.unidadeTrabalho.executar(async (): Promise<ContaGravada> => {
      const { criadoEm, ...loja } = await this.lojas.criar({
        nome: dados.nomeLoja,
        slug: dados.slug,
      });
      const usuario = await this.usuarios.inserirLojista({
        nome: dados.nome,
        email: normalizarEmail(dados.email),
        senhaHash,
        papel: 'lojista',
        tenantId: loja.id,
      });
      await this.assinaturas.criarEmTeste(loja.id, criadoEm);
      return { usuario, loja };
    });
  }
}

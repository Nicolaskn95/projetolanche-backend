import { atualizouUmDocumento } from '../../../../compartilhado/banco/atualizou-um-documento';
import type { RepositorioTokensRedefinicao } from '../../aplicacao/portas/repositorio-tokens-redefinicao.porta';
import type {
  TokenRedefinicao,
  TokenRedefinicaoUsado,
} from '../../dominio/token-redefinicao';
import { RepositorioPorTokenHash } from './repositorio-por-token-hash.mongodb';
import type { DocumentoTokenRedefinicao } from './tokens-redefinicao-senha.esquema';

export class RepositorioTokensRedefinicaoMongodb
  extends RepositorioPorTokenHash<DocumentoTokenRedefinicao, TokenRedefinicao>
  implements RepositorioTokensRedefinicao
{
  protected readonly campos = [
    'usuarioId',
    'tenantId',
    'tokenHash',
    'expiraEm',
    'usadoEm',
  ] as const;

  async criar(token: TokenRedefinicao): Promise<void> {
    await this.modelo.create([token]);
  }

  /** Atualização condicional: só um dos pedidos concorrentes encontra `usadoEm` ainda nulo. */
  async registrarUso(token: TokenRedefinicaoUsado): Promise<boolean> {
    return atualizouUmDocumento(
      await this.modelo.updateOne(
        { tokenHash: token.tokenHash, usadoEm: null },
        { $set: { usadoEm: token.usadoEm } },
      ),
    );
  }
}

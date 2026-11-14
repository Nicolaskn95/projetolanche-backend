import type { RepositorioSessoes } from '../../aplicacao/portas/repositorio-sessoes.porta';
import type { PrazoSessao, SessaoGravada } from '../../dominio/sessao';
import { RepositorioPorTokenHash } from './repositorio-por-token-hash.mongodb';
import type { DocumentoSessao } from './sessoes.esquema';

export class RepositorioSessoesMongodb
  extends RepositorioPorTokenHash<DocumentoSessao, SessaoGravada>
  implements RepositorioSessoes
{
  protected readonly campos = [
    'usuarioId',
    'tenantId',
    'tokenHash',
    'ultimoUsoEm',
    'expiraEm',
  ] as const;

  async criar(sessao: SessaoGravada): Promise<void> {
    await this.modelo.create([sessao]);
  }

  async prorrogarPorTokenHash(
    tokenHash: string,
    prazo: PrazoSessao,
  ): Promise<void> {
    await this.modelo.updateOne({ tokenHash }, { $set: prazo });
  }

  async revogarPorTokenHash(tokenHash: string): Promise<void> {
    await this.modelo.deleteOne({ tokenHash });
  }

  async revogarTodasDoUsuario(usuarioId: string): Promise<void> {
    await this.modelo.deleteMany({ usuarioId });
  }
}

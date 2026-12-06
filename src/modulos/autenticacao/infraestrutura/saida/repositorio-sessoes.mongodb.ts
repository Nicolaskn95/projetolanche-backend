import type { RepositorioSessoes } from '../../aplicacao/portas/repositorio-sessoes.porta';
import type {
  PrazoSessao,
  SessaoExistente,
  SessaoGravada,
} from '../../dominio/sessao';
import { RepositorioPorTokenHash } from './repositorio-por-token-hash.mongodb';
import type { DocumentoSessao } from './sessoes.esquema';

export class RepositorioSessoesMongodb
  extends RepositorioPorTokenHash<DocumentoSessao, SessaoExistente>
  implements RepositorioSessoes
{
  protected readonly campos = [
    'usuarioId',
    'tenantId',
    'tokenHash',
    'ultimoUsoEm',
    'expiraEm',
  ] as const;

  protected readonly comId = true;

  async criar(sessao: SessaoGravada): Promise<string> {
    const [criada] = await this.modelo.create([sessao]);
    return criada.id;
  }

  buscarPorId(id: string): Promise<SessaoExistente | null> {
    return this.buscarUm({ _id: id });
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

  async revogarOutrasDoUsuario(
    usuarioId: string,
    sessaoMantidaId: string,
  ): Promise<string[]> {
    const filtro = { usuarioId, _id: { $ne: sessaoMantidaId } };
    const ids = await this.modelo.distinct('_id', filtro);
    await this.modelo.deleteMany({ _id: { $in: ids } });
    return ids.map(String);
  }
}

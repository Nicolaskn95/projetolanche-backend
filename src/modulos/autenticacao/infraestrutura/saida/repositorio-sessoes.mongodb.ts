import type { HydratedDocument } from 'mongoose';

import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import { tenantIdDe } from '../../../../compartilhado/tenant/tenant-id';
import type { RepositorioSessoes } from '../../aplicacao/portas/repositorio-sessoes.porta';
import type { PrazoSessao, SessaoGravada } from '../../dominio/sessao';
import type { DocumentoSessao } from './sessoes.esquema';

function paraSessao(
  documento: HydratedDocument<DocumentoSessao>,
): SessaoGravada {
  const { usuarioId, tenantId, tokenHash, ultimoUsoEm, expiraEm } =
    documento.toObject({ flattenObjectIds: true });
  return {
    usuarioId,
    tenantId: converterSeExiste(tenantId, tenantIdDe),
    tokenHash,
    ultimoUsoEm,
    expiraEm,
  };
}

export class RepositorioSessoesMongodb
  extends RepositorioMongoose<DocumentoSessao>
  implements RepositorioSessoes
{
  async criar(sessao: SessaoGravada): Promise<void> {
    await this.modelo.create([sessao]);
  }

  async buscarPorTokenHash(tokenHash: string): Promise<SessaoGravada | null> {
    return converterSeExiste(
      await this.modelo.findOne({ tokenHash }),
      paraSessao,
    );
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
}

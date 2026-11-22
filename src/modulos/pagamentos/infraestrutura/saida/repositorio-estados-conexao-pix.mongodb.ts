import { createHash } from 'node:crypto';

import { achouDocumento } from '../../../../compartilhado/banco/achou-documento';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { RepositorioEstadosConexaoPix } from '../../aplicacao/portas/repositorio-estados-conexao-pix.porta';
import type { DocumentoEstadoConexaoPix } from './estados-conexao-pix.esquema';

function hashDoEstado(estado: string): string {
  return createHash('sha256').update(estado).digest('hex');
}

export class RepositorioEstadosConexaoPixMongodb
  extends RepositorioMongoose<DocumentoEstadoConexaoPix>
  implements RepositorioEstadosConexaoPix
{
  async criar(
    tenantId: TenantId,
    estado: string,
    expiraEm: Date,
  ): Promise<void> {
    await this.modelo.create({
      tenantId,
      estadoHash: hashDoEstado(estado),
      expiraEm,
    });
  }

  async consumir(
    tenantId: TenantId,
    estado: string,
    agora: Date,
  ): Promise<boolean> {
    const apagado = await this.modelo.findOneAndDelete({
      tenantId,
      estadoHash: hashDoEstado(estado),
      expiraEm: { $gt: agora },
    });
    return achouDocumento(apagado);
  }
}

import type { HydratedDocument } from 'mongoose';

import type { FaixaDistancia, ModoEntrega } from '../../../../contratos';
import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type {
  ConfiguracaoEntregaGravada,
  ConfiguracaoEntregaLoja,
} from '../../aplicacao/portas/configuracao-entrega-loja.porta';
import type { DocumentoLoja } from './lojas.esquema';

function paraConfiguracao(
  documento: HydratedDocument<DocumentoLoja>,
): ConfiguracaoEntregaGravada {
  const { modoEntrega, pontoLoja, faixasDistancia } = documento.toObject();
  return { modoEntrega, pontoLoja, faixas: faixasDistancia };
}

/** Adaptador da porta `ConfiguracaoEntregaLoja` sobre `lojas` (RF11, seção 4.2 do banco). */
export class ConfiguracaoEntregaLojaMongodb
  extends RepositorioMongoose<DocumentoLoja>
  implements ConfiguracaoEntregaLoja
{
  async obter(tenantId: TenantId): Promise<ConfiguracaoEntregaGravada | null> {
    return converterSeExiste(
      await this.modelo.findById(tenantId),
      paraConfiguracao,
    );
  }

  async gravarFaixas(
    tenantId: TenantId,
    faixas: readonly FaixaDistancia[],
  ): Promise<ConfiguracaoEntregaGravada | null> {
    return this.gravar(tenantId, { faixasDistancia: [...faixas] });
  }

  gravarModo(
    tenantId: TenantId,
    modoEntrega: ModoEntrega,
  ): Promise<ConfiguracaoEntregaGravada | null> {
    return this.gravar(tenantId, { modoEntrega });
  }

  private async gravar(
    tenantId: TenantId,
    alteracao: Partial<DocumentoLoja>,
  ): Promise<ConfiguracaoEntregaGravada | null> {
    return converterSeExiste(
      await this.modelo.findByIdAndUpdate(
        tenantId,
        { $set: alteracao },
        { returnDocument: 'after' },
      ),
      paraConfiguracao,
    );
  }
}

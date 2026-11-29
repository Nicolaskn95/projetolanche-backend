import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import type { ConfiguracaoPixPlataforma } from '../../../../contratos';
import type { RepositorioConfiguracaoPix } from '../../aplicacao/portas/repositorio-configuracao-pix.porta';
import {
  CHAVE_CONFIGURACAO_PIX,
  type DocumentoConfiguracaoPlataforma,
} from './configuracoes-plataforma.esquema';

/** Definição de PIX da plataforma: documento único (`chave: 'pix'`), sem `tenantId`; só o Super Admin grava. */
export class RepositorioConfiguracaoPixMongodb
  extends RepositorioMongoose<DocumentoConfiguracaoPlataforma>
  implements RepositorioConfiguracaoPix
{
  async obter(): Promise<ConfiguracaoPixPlataforma | null> {
    const documento = await this.modelo
      .findOne({ chave: CHAVE_CONFIGURACAO_PIX })
      .lean();
    return converterSeExiste(documento, ({ ativo, provedor }) => ({
      ativo,
      provedor,
    }));
  }

  async salvar({ ativo, provedor }: ConfiguracaoPixPlataforma): Promise<void> {
    await this.modelo.updateOne(
      { chave: CHAVE_CONFIGURACAO_PIX },
      { $set: { ativo, provedor, atualizadoEm: new Date() } },
      { upsert: true },
    );
  }
}

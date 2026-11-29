import { atualizouUmDocumento } from '../../../../compartilhado/banco/atualizou-um-documento';
import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { aceitarChaveDuplicada } from '../../../../compartilhado/banco/chave-duplicada';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import {
  tenantIdDe,
  type TenantId,
} from '../../../../compartilhado/tenant/tenant-id';
import type { AssinaturaConsultada } from '../../aplicacao/portas/cobranca-assinatura.porta';
import type {
  PlanoAssinado,
  RepositorioAssinaturas,
} from '../../aplicacao/portas/repositorio-assinaturas.porta';
import {
  assinaturaEmTeste,
  vencimentoGravado,
  type Assinatura,
} from '../../dominio/assinatura';
import type { DocumentoAssinatura } from './assinaturas.esquema';

const SEM_CRIACAO = { upsertedCount: 0 };

function paraAssinatura(
  documento: DocumentoAssinatura & { _id: unknown },
): Assinatura {
  return {
    tenantId: tenantIdDe(documento.tenantId.toString()),
    situacao: documento.situacao,
    fimTeste: documento.fimTeste,
    planoId: converterSeExiste(documento.planoId, String),
    valorMensal: documento.valorMensal,
    proximaCobrancaEm: documento.proximaCobrancaEm,
    idMercadoPago: documento.idMercadoPago,
    vencimentoEm: vencimentoGravado(documento.vencimentoEm, documento.fimTeste),
  };
}

/**
 * Assinaturas das lojas. Todo método recebe o `tenantId` e só enxerga o documento dele (RNF01,
 * RNF14); a criação é um `upsert` com `$setOnInsert`, que o índice único de `tenantId` serializa.
 * Exceção: `obterPorIdMercadoPago`, só para o job do webhook (seção 4.14).
 */
export class RepositorioAssinaturasMongodb
  extends RepositorioMongoose<DocumentoAssinatura>
  implements RepositorioAssinaturas
{
  async criarEmTeste(tenantId: TenantId, lojaCriadaEm: Date): Promise<boolean> {
    const resultado = await this.modelo
      .updateOne(
        { tenantId },
        { $setOnInsert: assinaturaEmTeste(tenantId, lojaCriadaEm) },
        { upsert: true },
      )
      // Outra gravação criou o documento no mesmo instante: ele existe, que é o que se queria.
      .catch((erro: unknown) => aceitarChaveDuplicada(erro, SEM_CRIACAO));
    return resultado.upsertedCount === 1;
  }

  async obterOuCriar(
    tenantId: TenantId,
    lojaCriadaEm: Date,
  ): Promise<Assinatura> {
    await this.criarEmTeste(tenantId, lojaCriadaEm);
    const documento = await this.modelo.findOne({ tenantId }).lean();
    if (documento === null) {
      throw new Error(`Assinatura da loja ${tenantId} não encontrada.`);
    }
    return paraAssinatura(documento);
  }

  async listarPorLojas(tenantIds: readonly TenantId[]): Promise<Assinatura[]> {
    const documentos = await this.modelo
      .find({ tenantId: { $in: tenantIds } })
      .lean();
    return documentos.map(paraAssinatura);
  }

  async gravarPlanoAssinado(
    tenantId: TenantId,
    idMercadoPagoLido: string | null,
    plano: PlanoAssinado,
  ): Promise<boolean> {
    const resultado = await this.modelo.updateOne(
      { tenantId, idMercadoPago: idMercadoPagoLido },
      {
        $set: {
          ...plano,
          situacao: 'aguardando_autorizacao',
          proximaCobrancaEm: null,
        },
      },
    );
    return atualizouUmDocumento(resultado);
  }

  async obterPorIdMercadoPago(
    idMercadoPago: string,
  ): Promise<Assinatura | null> {
    const documento = await this.modelo.findOne({ idMercadoPago }).lean();
    return converterSeExiste(documento, paraAssinatura);
  }

  async gravarSituacaoMercadoPago(
    tenantId: TenantId,
    idMercadoPago: string,
    {
      situacao,
      proximaCobrancaEm,
    }: Pick<AssinaturaConsultada, 'situacao' | 'proximaCobrancaEm'>,
  ): Promise<void> {
    await this.modelo.updateOne(
      { tenantId, idMercadoPago },
      { $set: { situacao, proximaCobrancaEm } },
    );
  }

  async avancarVencimento(
    tenantId: TenantId,
    vencimentoEm: Date,
  ): Promise<void> {
    await this.modelo.updateOne({ tenantId }, { $max: { vencimentoEm } });
  }
}

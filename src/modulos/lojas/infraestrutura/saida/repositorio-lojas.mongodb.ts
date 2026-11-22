import type { HydratedDocument } from 'mongoose';

import { traduzirChaveDuplicada } from '../../../../compartilhado/banco/chave-duplicada';
import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import {
  tenantIdDe,
  type TenantId,
} from '../../../../compartilhado/tenant/tenant-id';
import type { RepositorioLojas } from '../../aplicacao/portas/repositorio-lojas.porta';
import { slugIndisponivel } from '../../dominio/erros-loja';
import type { AlteracoesLoja, Loja, LojaNova } from '../../dominio/loja';
import type { DocumentoLoja } from './lojas.esquema';

function paraLoja(documento: HydratedDocument<DocumentoLoja>): Loja {
  const {
    _id,
    nome,
    slug,
    logoChave,
    corPrincipal,
    situacao,
    horarios,
    telefone,
    endereco,
    pausada,
    pedidoMinimo,
    tempoEstimadoEntregaMinutos,
    tempoEstimadoRetiradaMinutos,
    provedorPix,
  } = documento.toObject({ flattenObjectIds: true });
  return {
    id: tenantIdDe(_id),
    nome,
    slug,
    logoChave,
    corPrincipal,
    situacao,
    horarios,
    telefone,
    endereco,
    pausada,
    pedidoMinimo,
    tempoEstimadoEntregaMinutos,
    tempoEstimadoRetiradaMinutos,
    provedorPix,
  };
}

export class RepositorioLojasMongodb
  extends RepositorioMongoose<DocumentoLoja>
  implements RepositorioLojas
{
  async inserir(loja: LojaNova): Promise<Loja> {
    try {
      const [criada] = await this.modelo.create([loja]);
      return paraLoja(criada);
    } catch (erro) {
      throw traduzirChaveDuplicada(erro, { slug: slugIndisponivel });
    }
  }

  async buscarPorId(tenantId: TenantId): Promise<Loja | null> {
    return converterSeExiste(await this.modelo.findById(tenantId), paraLoja);
  }

  async buscarPorSlug(slug: string): Promise<Loja | null> {
    return converterSeExiste(await this.modelo.findOne({ slug }), paraLoja);
  }

  async atualizar(
    tenantId: TenantId,
    alteracoes: AlteracoesLoja,
  ): Promise<Loja | null> {
    return converterSeExiste(
      await this.modelo.findByIdAndUpdate(
        tenantId,
        { $set: alteracoes },
        { returnDocument: 'after' },
      ),
      paraLoja,
    );
  }

  async substituirLogo(
    tenantId: TenantId,
    logoChave: string | null,
  ): Promise<Loja | null> {
    return converterSeExiste(
      await this.modelo.findByIdAndUpdate(
        tenantId,
        { $set: { logoChave } },
        { returnDocument: 'before' },
      ),
      paraLoja,
    );
  }
}

import type { HydratedDocument } from 'mongoose';

import { RepositorioDaLoja } from '../../../../compartilhado/banco/repositorio-da-loja';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { RepositorioEntregadores } from '../../aplicacao/portas/repositorio-entregadores.porta';
import type { DadosEntregador, Entregador } from '../../dominio/entregador';
import type { DocumentoEntregador } from './entregadores.esquema';

function paraEntregador({
  _id,
  nome,
  whatsapp,
  ativo,
}: HydratedDocument<DocumentoEntregador>): Entregador {
  return { id: _id.toHexString(), nome, whatsapp, ativo };
}

/** Toda consulta filtra por tenantId: entregador de outra loja é como se não existisse. */
export class RepositorioEntregadoresMongodb
  extends RepositorioDaLoja<DocumentoEntregador, Entregador>
  implements RepositorioEntregadores
{
  protected readonly paraEntidade = paraEntregador;

  override async listar(tenantId: TenantId): Promise<Entregador[]> {
    const documentos = await this.modelo
      .find({ tenantId })
      .sort({ criadoEm: 1, _id: 1 });
    return documentos.map(paraEntregador);
  }

  async inserir(
    tenantId: TenantId,
    { nome, whatsapp }: DadosEntregador,
  ): Promise<Entregador> {
    const [criado] = await this.modelo.create([
      { tenantId, nome, whatsapp, ativo: true },
    ]);
    return paraEntregador(criado);
  }

  alterarAtivo(
    tenantId: TenantId,
    entregadorId: string,
    ativo: boolean,
  ): Promise<Entregador | null> {
    return this.gravarCampos(tenantId, entregadorId, { ativo });
  }

  atualizar(
    tenantId: TenantId,
    entregadorId: string,
    { nome, whatsapp }: DadosEntregador,
  ): Promise<Entregador | null> {
    return this.gravarCampos(tenantId, entregadorId, { nome, whatsapp });
  }
}

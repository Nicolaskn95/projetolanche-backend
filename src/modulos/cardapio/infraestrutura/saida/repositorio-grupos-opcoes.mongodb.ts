import type { HydratedDocument } from 'mongoose';

import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { RepositorioDaLoja } from '../../../../compartilhado/banco/repositorio-da-loja';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { RepositorioGruposOpcoes } from '../../aplicacao/portas/repositorio-grupos-opcoes.porta';
import type { DadosGrupoOpcoes, GrupoOpcoes } from '../../dominio/grupo-opcoes';
import type { DocumentoGrupoOpcoes } from './grupos-opcoes.esquema';

const DEPOIS = { returnDocument: 'after' } as const;

function paraGrupo(
  documento: HydratedDocument<DocumentoGrupoOpcoes>,
): GrupoOpcoes {
  const { _id, nome, minimo, maximo, opcoes } = documento.toObject({
    flattenObjectIds: true,
  });
  return {
    id: _id,
    nome,
    minimo,
    maximo,
    opcoes: opcoes.map(({ _id: id, nome, precoAdicional, esgotada }) => ({
      id,
      nome,
      precoAdicional,
      esgotada,
    })),
  };
}

/** Opção sem `id` vai sem `_id`, e o Mongoose lhe dá um novo; com `id`, mantém o mesmo `_id`. */
function paraDocumento({ opcoes, ...grupo }: DadosGrupoOpcoes) {
  return {
    ...grupo,
    opcoes: opcoes.map(({ id, ...opcao }) => ({ _id: id, ...opcao })),
  };
}

/** Toda consulta filtra por tenantId: grupo de outra loja é como se não existisse. */
export class RepositorioGruposOpcoesMongodb
  extends RepositorioDaLoja<DocumentoGrupoOpcoes, GrupoOpcoes>
  implements RepositorioGruposOpcoes
{
  protected readonly paraEntidade = paraGrupo;

  async listar(tenantId: TenantId): Promise<GrupoOpcoes[]> {
    return (await this.modelo.find({ tenantId })).map(paraGrupo);
  }

  async buscar(
    tenantId: TenantId,
    grupoId: string,
  ): Promise<GrupoOpcoes | null> {
    return converterSeExiste(
      await this.modelo.findOne({ _id: grupoId, tenantId }),
      paraGrupo,
    );
  }

  async inserir(
    tenantId: TenantId,
    dados: DadosGrupoOpcoes,
  ): Promise<GrupoOpcoes> {
    const [criado] = await this.modelo.create([
      { ...paraDocumento(dados), tenantId },
    ]);
    return paraGrupo(criado);
  }

  async substituir(
    tenantId: TenantId,
    grupoId: string,
    dados: DadosGrupoOpcoes,
  ): Promise<GrupoOpcoes | null> {
    return converterSeExiste(
      await this.modelo.findOneAndUpdate(
        { _id: grupoId, tenantId },
        { $set: paraDocumento(dados) },
        DEPOIS,
      ),
      paraGrupo,
    );
  }

  async definirOpcaoEsgotada(
    tenantId: TenantId,
    grupoId: string,
    opcaoId: string,
    esgotada: boolean,
  ): Promise<GrupoOpcoes | null> {
    return converterSeExiste(
      await this.modelo.findOneAndUpdate(
        { _id: grupoId, tenantId, 'opcoes._id': opcaoId },
        { $set: { 'opcoes.$.esgotada': esgotada } },
        DEPOIS,
      ),
      paraGrupo,
    );
  }
}

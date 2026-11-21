import type { HydratedDocument } from 'mongoose';

import { traduzirChaveDuplicada } from '../../../../compartilhado/banco/chave-duplicada';
import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { RepositorioDaLoja } from '../../../../compartilhado/banco/repositorio-da-loja';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { RepositorioZonasEntrega } from '../../aplicacao/portas/repositorio-zonas-entrega.porta';
import type { LugarNormalizado } from '../../dominio/nome-lugar';
import {
  zonaEntregaDuplicada,
  type DadosZonaEntrega,
  type ZonaEntrega,
} from '../../dominio/zona-entrega';
import type { DocumentoZonaEntrega } from './zonas-entrega.esquema';

function paraZona({
  _id,
  cidade,
  bairro,
  taxa,
}: HydratedDocument<DocumentoZonaEntrega>): ZonaEntrega {
  return { id: _id.toHexString(), cidade, bairro, taxa };
}

function paraFiltroLugar({ cidade, bairro }: LugarNormalizado) {
  return { cidadeNormalizada: cidade, bairroNormalizado: bairro };
}

function paraCampos({ cidade, bairro, taxa, lugar }: DadosZonaEntrega) {
  return { cidade, bairro, taxa, ...paraFiltroLugar(lugar) };
}

/** O índice único identificado pela última chave, `bairroNormalizado` (ARQUITETURA.md, 11.10). */
async function semDuplicar<T>(gravacao: Promise<T>): Promise<T> {
  try {
    return await gravacao;
  } catch (erro) {
    throw traduzirChaveDuplicada(erro, {
      bairroNormalizado: zonaEntregaDuplicada,
    });
  }
}

/** Toda consulta filtra por tenantId: zona de outra loja é como se não existisse. */
export class RepositorioZonasEntregaMongodb
  extends RepositorioDaLoja<DocumentoZonaEntrega, ZonaEntrega>
  implements RepositorioZonasEntrega
{
  protected readonly paraEntidade = paraZona;

  override async listar(tenantId: TenantId): Promise<ZonaEntrega[]> {
    const documentos = await this.modelo
      .find({ tenantId })
      .sort({ cidadeNormalizada: 1, bairroNormalizado: 1 });
    return documentos.map(paraZona);
  }

  async inserir(
    tenantId: TenantId,
    dados: DadosZonaEntrega,
  ): Promise<ZonaEntrega> {
    const [criada] = await semDuplicar(
      this.modelo.create([{ ...paraCampos(dados), tenantId }]),
    );
    return paraZona(criada);
  }

  substituir(
    tenantId: TenantId,
    zonaId: string,
    dados: DadosZonaEntrega,
  ): Promise<ZonaEntrega | null> {
    return semDuplicar(this.gravarCampos(tenantId, zonaId, paraCampos(dados)));
  }

  async buscarPorLugar(
    tenantId: TenantId,
    lugar: LugarNormalizado,
  ): Promise<ZonaEntrega | null> {
    return converterSeExiste(
      await this.modelo.findOne({ ...paraFiltroLugar(lugar), tenantId }),
      paraZona,
    );
  }
}

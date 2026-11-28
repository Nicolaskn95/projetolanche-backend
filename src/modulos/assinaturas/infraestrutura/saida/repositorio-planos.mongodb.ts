import type { HydratedDocument, UpdateQuery } from 'mongoose';

import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import type { RepositorioPlanos } from '../../aplicacao/portas/repositorio-planos.porta';
import type { DadosPlano, Plano } from '../../dominio/plano';
import type { DocumentoPlano } from './planos.esquema';

function paraPlano({
  _id,
  nome,
  valorMensal,
  ativo,
  criadoEm,
}: HydratedDocument<DocumentoPlano>): Plano {
  return {
    id: _id.toHexString(),
    nome,
    valorMensal,
    ativo,
    criadoEm: criadoEm.toISOString(),
  };
}

/** Planos da plataforma: a coleção não tem `tenantId`, e só o Super Admin chega aqui (RF31). */
export class RepositorioPlanosMongodb
  extends RepositorioMongoose<DocumentoPlano>
  implements RepositorioPlanos
{
  async listar(): Promise<Plano[]> {
    const documentos = await this.modelo.find().sort({ criadoEm: 1, _id: 1 });
    return documentos.map(paraPlano);
  }

  async obterPorId(planoId: string): Promise<Plano | null> {
    return converterSeExiste(await this.modelo.findById(planoId), paraPlano);
  }

  async inserir({ nome, valorMensal }: DadosPlano): Promise<Plano> {
    const [criado] = await this.modelo.create([{ nome, valorMensal }]);
    return paraPlano(criado);
  }

  atualizar(
    planoId: string,
    { nome, valorMensal }: DadosPlano,
  ): Promise<Plano | null> {
    return this.gravarCampos(planoId, { nome, valorMensal });
  }

  alterarAtivo(planoId: string, ativo: boolean): Promise<Plano | null> {
    return this.gravarCampos(planoId, { ativo });
  }

  private async gravarCampos(
    planoId: string,
    campos: UpdateQuery<DocumentoPlano>,
  ): Promise<Plano | null> {
    return converterSeExiste(
      await this.modelo.findOneAndUpdate(
        { _id: planoId },
        { $set: campos },
        { returnDocument: 'after' },
      ),
      paraPlano,
    );
  }
}

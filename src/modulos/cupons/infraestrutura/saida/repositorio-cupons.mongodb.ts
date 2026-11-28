import type { HydratedDocument } from 'mongoose';

import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { traduzirChaveDuplicada } from '../../../../compartilhado/banco/chave-duplicada';
import { RepositorioDaLoja } from '../../../../compartilhado/banco/repositorio-da-loja';
import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { RepositorioCupons } from '../../aplicacao/portas/repositorio-cupons.porta';
import {
  cupomCodigoDuplicado,
  type Cupom,
  type DadosCupom,
} from '../../dominio/cupom';
import type { DocumentoCupom } from './cupons.esquema';

function paraCupom({
  _id,
  codigo,
  tipo,
  valor,
  validoAte,
  subtotalMinimo,
  limiteUsos,
  umUsoPorCliente,
  usosRealizados,
  ativo,
}: HydratedDocument<DocumentoCupom>): Cupom {
  return {
    id: _id.toHexString(),
    codigo,
    desconto: { tipo, valor },
    validoAte,
    subtotalMinimo,
    limiteUsos,
    umUsoPorCliente,
    usosRealizados,
    ativo,
  };
}

function paraCampos({
  codigo,
  desconto,
  validoAte,
  subtotalMinimo,
  limiteUsos,
  umUsoPorCliente,
}: DadosCupom) {
  return {
    codigo,
    tipo: desconto.tipo,
    valor: desconto.valor,
    validoAte,
    subtotalMinimo,
    limiteUsos,
    umUsoPorCliente,
  };
}

/** O índice único é identificado pela última chave, `codigo` (ARQUITETURA.md, seção 11.10). */
async function semDuplicar<T>(gravacao: Promise<T>): Promise<T> {
  try {
    return await gravacao;
  } catch (erro) {
    throw traduzirChaveDuplicada(erro, { codigo: cupomCodigoDuplicado });
  }
}

/** Toda consulta filtra por tenantId: cupom de outra loja é como se não existisse. */
export class RepositorioCuponsMongodb
  extends RepositorioDaLoja<DocumentoCupom, Cupom>
  implements RepositorioCupons
{
  protected readonly paraEntidade = paraCupom;

  override async listar(tenantId: TenantId): Promise<Cupom[]> {
    const documentos = await this.modelo.find({ tenantId }).sort('_id');
    return documentos.map(paraCupom);
  }

  async buscarPorCodigo(
    tenantId: TenantId,
    codigo: string,
  ): Promise<Cupom | null> {
    return converterSeExiste(
      await this.modelo.findOne({ tenantId, codigo }),
      paraCupom,
    );
  }

  async inserir(tenantId: TenantId, dados: DadosCupom): Promise<Cupom> {
    const [criado] = await semDuplicar(
      this.modelo.create([{ ...paraCampos(dados), tenantId }]),
    );
    return paraCupom(criado);
  }

  atualizar(
    tenantId: TenantId,
    cupomId: string,
    dados: DadosCupom,
  ): Promise<Cupom | null> {
    return semDuplicar(this.gravarCampos(tenantId, cupomId, paraCampos(dados)));
  }

  alterarAtivo(
    tenantId: TenantId,
    cupomId: string,
    ativo: boolean,
  ): Promise<Cupom | null> {
    return this.gravarCampos(tenantId, cupomId, { ativo });
  }
}

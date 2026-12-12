import { Types, type HydratedDocument } from 'mongoose';

import { atualizouUmDocumento } from '../../../../compartilhado/banco/atualizou-um-documento';
import { traduzirChaveDuplicada } from '../../../../compartilhado/banco/chave-duplicada';
import { converterSeExiste } from '../../../../compartilhado/banco/converter-se-existe';
import { entidadeDaLoja } from '../../../../compartilhado/banco/entidade-da-loja';
import { RepositorioDaLoja } from '../../../../compartilhado/banco/repositorio-da-loja';
import { FUSO_HORARIO_PADRAO, type StatusPedido } from '../../../../contratos';
import { filtroDepoisDe } from '../../../../compartilhado/paginacao/filtro-depois-de';
import type { PosicaoCursor } from '../../../../compartilhado/paginacao/cursor';
import {
  tenantIdDe,
  type TenantId,
} from '../../../../compartilhado/tenant/tenant-id';
import {
  ChaveIdempotenciaJaUsada,
  type ChavePedido,
  type PedidoComAceiteVencido,
  type RepositorioPedidos,
} from '../../aplicacao/portas/repositorio-pedidos.porta';
import type { TotalDeEntregas } from '../../dominio/contagem-entregas';
import type { SomaDoDia } from '../../dominio/faturamento';
import type { FiltroKanban } from '../../dominio/kanban';
import type { MudancaDeStatus } from '../../dominio/mudanca-status';
import type { Pedido, PedidoNovo } from '../../dominio/pedido';
import type { DocumentoPedido } from './pedidos.esquema';

/** `entregadorId` solto na raiz é legado anterior à etapa 4: o entregador mora em `entregador` (seção 4.10). */
function paraPedido(documento: HydratedDocument<DocumentoPedido>): Pedido {
  const { atualizadoEm: _atualizadoEm, ...pedido } = entidadeDaLoja(
    documento.toObject({ flattenObjectIds: true }),
  );
  const { entregadorId: _legado, ...semLegado } = pedido as typeof pedido & {
    entregadorId?: unknown;
  };
  // O esquema grava só as formas de `CalculoEntrega` (seção 4.10): bairro sem faixa, raio sem zona.
  return semLegado as Pedido;
}

/** Toda consulta filtra por tenantId: pedido de outra loja é como se não existisse (RNF14). */
export class RepositorioPedidosMongodb
  extends RepositorioDaLoja<DocumentoPedido, Pedido>
  implements RepositorioPedidos
{
  /** `buscar(tenantId, pedidoId)` vem da base, filtrando por `{ _id, tenantId }`. */
  protected readonly paraEntidade = paraPedido;

  /** Pelos índices únicos `{ tenantId, chaveIdempotencia }` e `{ tenantId, tokenAcompanhamento }` (seção 4.10). */
  async buscarPorChave(
    tenantId: TenantId,
    chave: ChavePedido,
  ): Promise<Pedido | null> {
    return converterSeExiste(
      await this.modelo.findOne({ ...chave, tenantId }),
      paraPedido,
    );
  }

  /**
   * Pelos índices `{ tenantId, status, criadoEm }` e `{ tenantId, concluidoEm }` (seção 4.10); o
   * `_id` desempata pedidos criados no mesmo milissegundo.
   */
  async listarKanban(
    tenantId: TenantId,
    { emAndamento, concluidosDesde }: FiltroKanban,
  ): Promise<Pedido[]> {
    const documentos = await this.modelo
      .find({
        tenantId,
        $or: [
          { status: { $in: emAndamento } },
          { status: 'concluido', concluidoEm: { $gte: concluidosDesde } },
        ],
      })
      .sort({ criadoEm: 1, _id: 1 });
    return documentos.map(paraPedido);
  }

  /** Pelo `_id`, sempre com o `tenantId` (RNF14). */
  async listarPorIds(
    tenantId: TenantId,
    ids: readonly string[],
  ): Promise<Pedido[]> {
    const documentos = await this.modelo.find({ tenantId, _id: { $in: ids } });
    return documentos.map(paraPedido);
  }

  /** Pelo índice `{ tenantId, clienteId, criadoEm, _id }` (seção 4.10), `criadoEm` e `_id` decrescentes. */
  async listarPorCliente(
    tenantId: TenantId,
    clienteId: string,
    depoisDe: PosicaoCursor | null,
    limite: number,
  ): Promise<Pedido[]> {
    const documentos = await this.modelo
      .find({ tenantId, clienteId, ...filtroDepoisDe('criadoEm', depoisDe) })
      .sort({ criadoEm: -1, _id: -1 })
      .limit(limite);
    return documentos.map(paraPedido);
  }

  /** Pelo índice `{ tenantId, clienteId, criadoEm, _id }` (seção 4.10); só o status é lido. */
  async statusDoCliente(
    tenantId: TenantId,
    clienteId: string,
  ): Promise<StatusPedido[]> {
    const documentos = await this.modelo
      .find({ tenantId, clienteId })
      .select('status');
    return documentos.map(({ status }) => status);
  }

  /**
   * O motivo do cancelamento também (G2: o lojista pode ter escrito o nome nele). Os campos viram `null` com `$set` (e `itens.$[].observacao` em todos os itens), mantendo o
   * resto do pedido (seção 11.45). Os ids são lidos na mesma transação, antes da gravação.
   */
  async anonimizarDoCliente(
    tenantId: TenantId,
    clienteId: string,
  ): Promise<string[]> {
    const filtro = { tenantId, clienteId };
    const documentos = await this.modelo.find(filtro).select('_id');
    await this.modelo.updateMany(filtro, {
      $set: {
        'cliente.nome': null,
        'cliente.whatsapp': null,
        endereco: null,
        motivoCancelamento: null,
        'itens.$[].observacao': null,
      },
    });
    // O ponto de entrega sai do pedido (RNF09, S6-6); `$ne: null` poupa a Retirada e os pedidos anteriores.
    await this.modelo.updateMany(
      { ...filtro, calculoEntrega: { $ne: null } },
      { $set: { 'calculoEntrega.pontoEntrega': null } },
    );
    return documentos.map(({ _id }) => _id.toHexString());
  }

  /** O índice único identificado pela última chave, `chaveIdempotencia` (ARQUITETURA.md, 11.10). */
  async inserir(tenantId: TenantId, pedido: PedidoNovo): Promise<Pedido> {
    try {
      const [criado] = await this.modelo.create([
        {
          ...pedido,
          itens: [...pedido.itens],
          historicoStatus: [...pedido.historicoStatus],
          tenantId,
        },
      ]);
      return paraPedido(criado);
    } catch (erro) {
      throw traduzirChaveDuplicada(erro, {
        chaveIdempotencia: () => new ChaveIdempotenciaJaUsada(),
      });
    }
  }

  /** Filtro `{ _id, tenantId, status lido }`, `$set` e `$push` numa só operação (seção 11.11). */
  /**
   * Pelo índice `{ status, limiteAceiteEm }` (seção 4.10). Sem `tenantId`, como a varredura de
   * pagamentos: cada item leva o do próprio pedido.
   */
  async listarComAceiteVencido(agora: Date): Promise<PedidoComAceiteVencido[]> {
    const documentos = await this.modelo
      .find(
        { status: 'novo', limiteAceiteEm: { $lte: agora } },
        { tenantId: 1, numero: 1, limiteAceiteEm: 1 },
      )
      .lean();
    return documentos.map(({ _id, tenantId, numero, limiteAceiteEm }) => ({
      tenantId: tenantIdDe(tenantId.toString()),
      pedidoId: _id.toString(),
      numero,
      // O filtro `$lte` só aceita documento com a data gravada.
      limiteAceiteEm: limiteAceiteEm as Date,
    }));
  }

  /** Pelo índice `{ tenantId, origemCancelamento, canceladoEm }` (seção 4.10), `canceladoEm` decrescente. */
  async listarCanceladosAutomaticamenteDesde(
    tenantId: TenantId,
    desde: Date,
  ): Promise<Pedido[]> {
    const documentos = await this.modelo
      .find({
        tenantId,
        origemCancelamento: 'falta_resposta',
        canceladoEm: { $gte: desde },
      })
      .sort({ canceladoEm: -1, _id: -1 });
    return documentos.map(paraPedido);
  }

  async mudarStatus(
    tenantId: TenantId,
    pedidoId: string,
    { de, registro, campos, limiteAceiteAte }: MudancaDeStatus,
  ): Promise<boolean> {
    const limite =
      limiteAceiteAte === undefined
        ? {}
        : { limiteAceiteEm: { $lte: limiteAceiteAte } };
    return atualizouUmDocumento(
      await this.modelo.updateOne(
        { _id: pedidoId, tenantId, status: de, ...limite },
        {
          $set: { ...campos, status: registro.status },
          $push: { historicoStatus: registro },
        },
      ),
    );
  }

  /**
   * Agregação pelo índice `{ tenantId, entregador.entregadorId, concluidoEm }` (seção 4.10). A
   * agregação não converte tipos: `tenantId` e `entregadorId` voltam a ObjectId aqui.
   */
  async contarConcluidosPorEntregador(
    tenantId: TenantId,
    inicioUtc: Date,
    fimExclusivoUtc: Date,
  ): Promise<TotalDeEntregas[]> {
    const grupos = await this.modelo.aggregate<{
      _id: Types.ObjectId;
      total: number;
    }>([
      {
        $match: {
          tenantId: new Types.ObjectId(tenantId),
          'entregador.entregadorId': { $ne: null },
          status: 'concluido',
          concluidoEm: { $gte: inicioUtc, $lt: fimExclusivoUtc },
        },
      },
      { $group: { _id: '$entregador.entregadorId', total: { $sum: 1 } } },
    ]);
    return grupos.map(({ _id, total }) => ({
      entregadorId: _id.toString(),
      entregasConcluidas: total,
    }));
  }

  /** Agregação pelo índice `{ tenantId, concluidoEm }` (seção 4.10); o dia é o do fuso da loja (E5-2 a). */
  async somarConcluidosPorDia(
    tenantId: TenantId,
    inicio: Date,
    fim: Date,
  ): Promise<SomaDoDia[]> {
    const grupos = await this.modelo.aggregate<{
      _id: string;
      faturamento: number;
      taxasEntrega: number;
      quantidadePedidos: number;
    }>([
      {
        $match: {
          tenantId: new Types.ObjectId(tenantId),
          status: 'concluido',
          concluidoEm: { $gte: inicio, $lt: fim },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              date: '$concluidoEm',
              format: '%Y-%m-%d',
              timezone: FUSO_HORARIO_PADRAO,
            },
          },
          faturamento: { $sum: '$total' },
          taxasEntrega: { $sum: '$taxaEntrega' },
          quantidadePedidos: { $sum: 1 },
        },
      },
    ]);
    return grupos.map(({ _id, ...somas }) => ({ dia: _id, ...somas }));
  }
}

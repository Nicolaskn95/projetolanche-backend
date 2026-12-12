import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type { TokensAleatorios } from '../../src/compartilhado/tokens/tokens-aleatorios.porta';
import type { PagamentoPixDoPedido } from '../../src/modulos/pedidos/dominio/pagamento-do-pedido';
import type { NotificadorPedidos } from '../../src/modulos/pedidos/aplicacao/portas/notificador-pedidos.porta';
import type { RepositorioContadores } from '../../src/modulos/pedidos/aplicacao/portas/repositorio-contadores.porta';
import {
  ChaveIdempotenciaJaUsada,
  type ChavePedido,
  type PedidoComAceiteVencido,
  type RepositorioPedidos,
} from '../../src/modulos/pedidos/aplicacao/portas/repositorio-pedidos.porta';
import {
  comMudanca,
  type MudancaDeStatus,
} from '../../src/modulos/pedidos/dominio/mudanca-status';
import type { SomaDoDia } from '../../src/modulos/pedidos/dominio/faturamento';
import { dataCivilNoFuso } from '../../src/compartilhado/tempo/data-civil';
import { FUSO_HORARIO_PADRAO, type StatusPedido } from '../../src/contratos';
import type { TotalDeEntregas } from '../../src/modulos/pedidos/dominio/contagem-entregas';
import type { FiltroKanban } from '../../src/modulos/pedidos/dominio/kanban';
import type {
  Pedido,
  PedidoNovo,
} from '../../src/modulos/pedidos/dominio/pedido';
import type { PosicaoCursor } from '../../src/compartilhado/paginacao/cursor';
import { proximoId } from './ids';
import { paginaEmMemoria } from './pagina-em-memoria';

/** Pedidos em memória, com a chave de idempotência única por loja, como o índice do MongoDB. */
export class RepositorioPedidosMemoria implements RepositorioPedidos {
  pedidos: (Pedido & { readonly tenantId: TenantId })[] = [];

  /** Chamado antes de cada gravação; o teste o usa para simular outra requisição gravando antes. */
  aoGravar: () => void = () => undefined;

  buscarPorChave(
    tenantId: TenantId,
    chave: ChavePedido,
  ): Promise<Pedido | null> {
    const pedido = this.pedidos.find(
      (p) =>
        p.tenantId === tenantId &&
        Object.entries(chave).every(
          ([campo, valor]) => p[campo as keyof ChavePedido] === valor,
        ),
    );
    return Promise.resolve(pedido === undefined ? null : semTenant(pedido));
  }

  buscar(tenantId: TenantId, pedidoId: string): Promise<Pedido | null> {
    const pedido = this.pedidos.find(
      (p) => p.tenantId === tenantId && p.id === pedidoId,
    );
    return Promise.resolve(pedido === undefined ? null : semTenant(pedido));
  }

  /** Como a consulta do MongoDB: em andamento ou concluído desde o início do dia, por criadoEm. */
  listarKanban(tenantId: TenantId, filtro: FiltroKanban): Promise<Pedido[]> {
    const aceito = (p: Pedido) =>
      filtro.emAndamento.includes(p.status) ||
      (p.status === 'concluido' &&
        p.concluidoEm !== null &&
        p.concluidoEm >= filtro.concluidosDesde);
    return Promise.resolve(
      this.pedidos
        .filter((p) => p.tenantId === tenantId && aceito(p))
        .sort((a, b) => a.criadoEm.getTime() - b.criadoEm.getTime())
        .map(semTenant),
    );
  }

  listarPorIds(tenantId: TenantId, ids: readonly string[]): Promise<Pedido[]> {
    return Promise.resolve(
      this.pedidos
        .filter((p) => p.tenantId === tenantId && ids.includes(p.id))
        .map(semTenant),
    );
  }

  statusDoCliente(
    tenantId: TenantId,
    clienteId: string,
  ): Promise<StatusPedido[]> {
    return Promise.resolve(
      this.pedidos
        .filter((p) => p.tenantId === tenantId && p.clienteId === clienteId)
        .map((p) => p.status),
    );
  }

  anonimizarDoCliente(
    tenantId: TenantId,
    clienteId: string,
  ): Promise<string[]> {
    this.aoGravar();
    const ids: string[] = [];
    this.pedidos = this.pedidos.map((p) => {
      if (p.tenantId !== tenantId || p.clienteId !== clienteId) return p;
      ids.push(p.id);
      return {
        ...p,
        cliente: { nome: null, whatsapp: null },
        endereco: null,
        calculoEntrega:
          p.calculoEntrega?.modo === 'raio'
            ? { ...p.calculoEntrega, pontoEntrega: null }
            : p.calculoEntrega,
        motivoCancelamento: null,
        itens: p.itens.map((item) => ({ ...item, observacao: null })),
      };
    });
    return Promise.resolve(ids);
  }

  async inserir(tenantId: TenantId, pedido: PedidoNovo): Promise<Pedido> {
    this.aoGravar();
    if (
      await this.buscarPorChave(tenantId, {
        chaveIdempotencia: pedido.chaveIdempotencia,
      })
    ) {
      throw new ChaveIdempotenciaJaUsada();
    }
    const gravado = {
      ...pedido,
      id: proximoId(),
      criadoEm: new Date('2026-11-20T22:00:00.000Z'),
    };
    this.pedidos.push({ ...gravado, tenantId });
    return gravado;
  }

  /** Como a agregação do MongoDB: concluídos com entregador e `concluidoEm` em `[inicio, fim)`. */
  contarConcluidosPorEntregador(
    tenantId: TenantId,
    inicioUtc: Date,
    fimExclusivoUtc: Date,
  ): Promise<TotalDeEntregas[]> {
    const totais = new Map<string, number>();
    for (const p of this.pedidos) {
      const quando = p.concluidoEm;
      if (
        p.tenantId === tenantId &&
        p.status === 'concluido' &&
        p.entregador !== null &&
        quando !== null &&
        quando >= inicioUtc &&
        quando < fimExclusivoUtc
      ) {
        const id = p.entregador.entregadorId;
        totais.set(id, (totais.get(id) ?? 0) + 1);
      }
    }
    return Promise.resolve(
      [...totais].map(([entregadorId, entregasConcluidas]) => ({
        entregadorId,
        entregasConcluidas,
      })),
    );
  }

  /** Como a agregação do MongoDB: concluídos em `[inicio, fim)`, somados pelo dia civil de São Paulo. */
  somarConcluidosPorDia(
    tenantId: TenantId,
    inicio: Date,
    fim: Date,
  ): Promise<SomaDoDia[]> {
    const somas = new Map<string, SomaDoDia>();
    for (const p of this.pedidos) {
      const quando = p.concluidoEm;
      if (
        p.tenantId === tenantId &&
        p.status === 'concluido' &&
        quando !== null &&
        quando >= inicio &&
        quando < fim
      ) {
        const dia = dataCivilNoFuso(quando, FUSO_HORARIO_PADRAO);
        const atual = somas.get(dia);
        somas.set(dia, {
          dia,
          faturamento: (atual?.faturamento ?? 0) + p.total,
          taxasEntrega: (atual?.taxasEntrega ?? 0) + p.taxaEntrega,
          quantidadePedidos: (atual?.quantidadePedidos ?? 0) + 1,
        });
      }
    }
    return Promise.resolve([...somas.values()]);
  }

  listarPorCliente(
    tenantId: TenantId,
    clienteId: string,
    depoisDe: PosicaoCursor | null,
    limite: number,
  ): Promise<Pedido[]> {
    const doCliente = this.pedidos.filter(
      (p) => p.tenantId === tenantId && p.clienteId === clienteId,
    );
    return Promise.resolve(
      paginaEmMemoria(doCliente, (p) => p.criadoEm, depoisDe, limite).map(
        semTenant,
      ),
    );
  }

  /** Como a consulta do MongoDB: `novo` com `limiteAceiteEm` até `agora`, de qualquer loja. */
  listarComAceiteVencido(agora: Date): Promise<PedidoComAceiteVencido[]> {
    return Promise.resolve(
      this.pedidos.flatMap(
        ({ tenantId, id, numero, status, limiteAceiteEm }) =>
          status === 'novo' &&
          limiteAceiteEm !== null &&
          limiteAceiteEm <= agora
            ? [{ tenantId, pedidoId: id, numero, limiteAceiteEm }]
            : [],
      ),
    );
  }

  /** Como a consulta do MongoDB: `falta_resposta` com `canceladoEm` desde `desde`, mais recente primeiro. */
  listarCanceladosAutomaticamenteDesde(
    tenantId: TenantId,
    desde: Date,
  ): Promise<Pedido[]> {
    return Promise.resolve(
      this.pedidos
        .filter(
          (p) =>
            p.tenantId === tenantId &&
            p.origemCancelamento === 'falta_resposta' &&
            p.canceladoEm !== null &&
            p.canceladoEm >= desde,
        )
        .sort(
          (a, b) =>
            (b.canceladoEm as Date).getTime() -
            (a.canceladoEm as Date).getTime(),
        )
        .map(semTenant),
    );
  }

  /**
   * Atualização condicional, como o filtro `{ _id, tenantId, status }` do MongoDB, mais
   * `limiteAceiteEm` até `limiteAceiteAte` quando a mudança o exige.
   */
  mudarStatus(
    tenantId: TenantId,
    pedidoId: string,
    mudanca: MudancaDeStatus,
  ): Promise<boolean> {
    this.aoGravar();
    const limite = mudanca.limiteAceiteAte;
    const indice = this.pedidos.findIndex(
      (p) =>
        p.tenantId === tenantId &&
        p.id === pedidoId &&
        p.status === mudanca.de &&
        (limite === undefined ||
          (p.limiteAceiteEm !== null && p.limiteAceiteEm <= limite)),
    );
    if (indice >= 0) {
      this.pedidos[indice] = comMudanca(this.pedidos[indice], mudanca);
    }
    return Promise.resolve(indice >= 0);
  }
}

function semTenant({
  tenantId: _tenantId,
  ...pedido
}: Pedido & { readonly tenantId: TenantId }): Pedido {
  return pedido;
}

/** Um contador por loja, começando em 1. */
export class RepositorioContadoresMemoria implements RepositorioContadores {
  readonly valores = new Map<TenantId, number>();

  aoGravar: () => void = () => undefined;

  proximoNumeroPedido(tenantId: TenantId): Promise<number> {
    this.aoGravar();
    const valor = (this.valores.get(tenantId) ?? 0) + 1;
    this.valores.set(tenantId, valor);
    return Promise.resolve(valor);
  }
}

/** Guarda o que foi avisado, para o teste conferir. */
export class NotificadorPedidosMemoria implements NotificadorPedidos {
  readonly recebidos: Pedido[] = [];
  readonly atualizados: Pedido[] = [];
  readonly confirmados: Pedido[] = [];
  readonly canceladosAutomaticamente: Pedido[] = [];
  /** O nome de cada aviso, na ordem em que foram dados. */
  readonly avisos: string[] = [];
  /** A loja de cada aviso, na ordem em que foram dados. */
  readonly lojasAvisadas: TenantId[] = [];
  /** O pagamento de cada aviso, na mesma ordem. */
  readonly pagamentosAvisados: (PagamentoPixDoPedido | null)[] = [];

  /** Chamado a cada aviso; o teste o usa para ver se o aviso ocorre fora da transação. */
  aoAvisar: () => void = () => undefined;

  pedidoRecebido(
    tenantId: TenantId,
    pedido: Pedido,
    pagamento: PagamentoPixDoPedido | null,
  ): void {
    this.aoAvisar();
    this.lojasAvisadas.push(tenantId);
    this.pagamentosAvisados.push(pagamento);
    this.recebidos.push(pedido);
  }

  pedidoAtualizado(
    tenantId: TenantId,
    pedido: Pedido,
    pagamento: PagamentoPixDoPedido | null,
  ): void {
    this.aoAvisar();
    this.avisos.push('pedidoAtualizado');
    this.lojasAvisadas.push(tenantId);
    this.pagamentosAvisados.push(pagamento);
    this.atualizados.push(pedido);
  }

  pedidoCanceladoAutomaticamente(
    tenantId: TenantId,
    pedido: Pedido,
    pagamento: PagamentoPixDoPedido | null,
  ): void {
    this.aoAvisar();
    this.avisos.push('pedidoCanceladoAutomaticamente');
    this.lojasAvisadas.push(tenantId);
    this.pagamentosAvisados.push(pagamento);
    this.canceladosAutomaticamente.push(pedido);
  }

  pagamentoConfirmado(
    tenantId: TenantId,
    pedido: Pedido,
    pagamento: PagamentoPixDoPedido,
  ): void {
    this.aoAvisar();
    this.lojasAvisadas.push(tenantId);
    this.pagamentosAvisados.push(pagamento);
    this.confirmados.push(pedido);
  }
}

/** Tokens previsíveis: `<prefixo>-1`, `<prefixo>-2`... */
export class TokensAleatoriosFalso implements TokensAleatorios {
  private gerados = 0;

  constructor(private readonly prefixo = 'token') {}

  gerar(): string {
    this.gerados += 1;
    return `${this.prefixo}-${this.gerados}`;
  }
}

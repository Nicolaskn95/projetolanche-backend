import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { ObterFaturamentoMes } from '../../../../../../src/modulos/pedidos/aplicacao/casos-de-uso/obter-faturamento-mes.caso-de-uso';
import type { Pedido } from '../../../../../../src/modulos/pedidos/dominio/pedido';
import { pedidoDeTeste } from '../../../../../apoio/pedido-de-teste';
import { RepositorioPedidosMemoria } from '../../../../../apoio/pedidos-em-memoria';
import { RelogioFixo } from '../../../../../apoio/relogio.fixo';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');

describe('ObterFaturamentoMes (RF13, E5-2 a E5-4)', () => {
  let pedidos: RepositorioPedidosMemoria;
  let relogio: RelogioFixo;
  let caso: ObterFaturamentoMes;

  const pedido = (
    tenantId: typeof ANA,
    em: string,
    total: number,
    taxaEntrega: number,
    campos: Partial<Pedido> = {},
  ) =>
    pedidos.pedidos.push({
      ...pedidoDeTeste({
        status: 'concluido',
        concluidoEm: new Date(em),
        total,
        taxaEntrega,
        ...campos,
      }),
      tenantId,
    });

  beforeEach(() => {
    pedidos = new RepositorioPedidosMemoria();
    relogio = new RelogioFixo(new Date('2026-11-28T15:00:00.000Z'));
    caso = new ObterFaturamentoMes(pedidos, relogio);
  });

  it('soma só concluídos do mês pedido, no dia da conclusão em São Paulo, e nada de outra loja', async () => {
    pedido(ANA, '2026-11-20T15:00:00.000Z', 3000, 500);
    pedido(ANA, '2026-11-20T20:00:00.000Z', 2001, 0);
    pedido(ANA, '2026-11-01T03:00:00.000Z', 1000, 0);
    pedido(ANA, '2026-11-01T02:59:59.999Z', 9999, 100);
    pedido(ANA, '2026-12-01T02:59:59.999Z', 700, 0);
    pedido(ANA, '2026-12-01T03:00:00.000Z', 8888, 100);
    pedido(ANA, '2026-11-20T15:00:00.000Z', 7777, 0, { status: 'cancelado' });
    pedido(ANA, '2026-11-20T15:00:00.000Z', 6666, 0, { status: 'recusado' });
    pedido(ANA, '2026-11-20T15:00:00.000Z', 5555, 0, { status: 'em_preparo' });
    pedido(ANA, '2026-11-20T15:00:00.000Z', 3333, 0, {
      status: 'aguardando_pagamento',
    });
    pedido(BETO, '2026-11-20T15:00:00.000Z', 4444, 400);

    const resposta = await caso.executar(ANA, { mes: '2026-11' });

    expect(resposta.mes).toBe('2026-11');
    expect(resposta.totalMes).toEqual({
      faturamento: 6701,
      taxasEntrega: 500,
      quantidadePedidos: 4,
      ticketMedio: 1675,
    });
    expect(resposta.dias[0]).toMatchObject({
      dia: '2026-11-01',
      faturamento: 1000,
      quantidadePedidos: 1,
    });
    expect(resposta.dias[19]).toMatchObject({
      dia: '2026-11-20',
      faturamento: 5001,
      taxasEntrega: 500,
      quantidadePedidos: 2,
      ticketMedio: 2500,
    });
    expect(resposta.dias[29]).toMatchObject({
      dia: '2026-11-30',
      faturamento: 700,
    });
  });

  it('pedido criado num mês e concluído no seguinte conta no mês da conclusão', async () => {
    pedido(ANA, '2026-12-01T03:00:00.000Z', 1200, 0, {
      criadoEm: new Date('2026-11-30T22:00:00.000Z'),
    });
    expect(
      (await caso.executar(ANA, { mes: '2026-11' })).totalMes,
    ).toMatchObject({ quantidadePedidos: 0 });
    const dezembro = await caso.executar(ANA, { mes: '2026-12' });
    expect(dezembro.dias[0]).toMatchObject({
      dia: '2026-12-01',
      faturamento: 1200,
    });
  });

  it('sem mes, usa o mês atual do relógio em São Paulo, mesmo depois da virada em UTC', async () => {
    relogio = new RelogioFixo(new Date('2026-12-01T01:00:00.000Z'));
    caso = new ObterFaturamentoMes(pedidos, relogio);
    pedido(ANA, '2026-11-30T12:00:00.000Z', 900, 0);

    const resposta = await caso.executar(ANA, {});

    expect(resposta.mes).toBe('2026-11');
    expect(resposta.totalMes.faturamento).toBe(900);
  });
});

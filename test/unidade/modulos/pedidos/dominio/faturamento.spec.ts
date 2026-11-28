import { faturamentoMesSchema } from '../../../../../src/contratos';
import { montarFaturamentoMes } from '../../../../../src/modulos/pedidos/dominio/faturamento';

describe('montarFaturamentoMes (RF13, E5-2 a E5-4)', () => {
  it.each([
    ['2026-02', 28],
    ['2024-02', 29],
    ['2026-04', 30],
    ['2026-12', 31],
  ])('%s tem uma linha por dia: %i', (mes, quantidade) => {
    const { dias } = montarFaturamentoMes(mes, []);
    expect(dias).toHaveLength(quantidade);
    expect(dias[0].dia).toBe(`${mes}-01`);
    expect(dias[quantidade - 1].dia).toBe(`${mes}-${quantidade}`);
  });

  it('mês sem pedido: tudo zero, sem dividir por zero', () => {
    const zeros = {
      faturamento: 0,
      taxasEntrega: 0,
      quantidadePedidos: 0,
      ticketMedio: 0,
    };
    const resposta = montarFaturamentoMes('2026-11', []);
    expect(resposta.totalMes).toEqual(zeros);
    expect(resposta.dias[3]).toEqual({ dia: '2026-11-04', ...zeros });
  });

  it('soma o mês, calcula o ticket médio de cada dia e do mês pelos números do mês', () => {
    const resposta = montarFaturamentoMes('2026-11', [
      {
        dia: '2026-11-20',
        faturamento: 5001,
        taxasEntrega: 500,
        quantidadePedidos: 2,
      },
      {
        dia: '2026-11-03',
        faturamento: 1000,
        taxasEntrega: 0,
        quantidadePedidos: 1,
      },
    ]);
    expect(resposta.mes).toBe('2026-11');
    expect(resposta.dias[19]).toEqual({
      dia: '2026-11-20',
      faturamento: 5001,
      taxasEntrega: 500,
      quantidadePedidos: 2,
      ticketMedio: 2500,
    });
    expect(resposta.dias[2].ticketMedio).toBe(1000);
    expect(resposta.totalMes).toEqual({
      faturamento: 6001,
      taxasEntrega: 500,
      quantidadePedidos: 3,
      ticketMedio: 2000,
    });
  });

  it('a saída cabe no esquema do contrato', () => {
    const resposta = montarFaturamentoMes('2026-11', [
      {
        dia: '2026-11-20',
        faturamento: 5001,
        taxasEntrega: 500,
        quantidadePedidos: 2,
      },
    ]);
    expect(faturamentoMesSchema.parse(resposta)).toEqual(resposta);
  });
});

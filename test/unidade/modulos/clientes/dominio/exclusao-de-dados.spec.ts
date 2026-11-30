import { STATUS_PEDIDO } from '../../../../../src/contratos';
import {
  STATUS_QUE_ENCERRAM_PEDIDO,
  exclusaoRecusada,
} from '../../../../../src/modulos/clientes/dominio/exclusao-de-dados';

describe('exclusaoRecusada (RNF09, E7-3 a)', () => {
  it.each(STATUS_PEDIDO.filter((s) => !STATUS_QUE_ENCERRAM_PEDIDO.includes(s)))(
    'recusa com um pedido em %s',
    (status) => {
      expect(exclusaoRecusada(['concluido', status])).toBe(true);
    },
  );

  it.each(['concluido', 'recusado', 'cancelado'] as const)(
    'permite quando o único pedido está em %s',
    (status) => {
      expect(exclusaoRecusada([status])).toBe(false);
    },
  );

  it('permite cliente sem pedidos', () => {
    expect(exclusaoRecusada([])).toBe(false);
  });

  it('os status que encerram são exatamente concluido, recusado e cancelado', () => {
    expect([...STATUS_QUE_ENCERRAM_PEDIDO].sort()).toEqual([
      'cancelado',
      'concluido',
      'recusado',
    ]);
  });
});

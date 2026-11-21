import {
  salaDaLoja,
  salaDoPedido,
} from '../../../../src/compartilhado/tempo-real/salas';
import { tenantIdDe } from '../../../../src/compartilhado/tenant/tenant-id';

describe('salas do tempo real (ARQUITETURA.md, seção 7.3)', () => {
  it('a sala do painel é loja:<tenantId>', () => {
    expect(salaDaLoja(tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa'))).toBe(
      'loja:aaaaaaaaaaaaaaaaaaaaaaaa',
    );
  });

  it('a sala do acompanhamento é pedido:<pedidoId>, nunca o token', () => {
    expect(salaDoPedido('bbbbbbbbbbbbbbbbbbbbbbbb')).toBe(
      'pedido:bbbbbbbbbbbbbbbbbbbbbbbb',
    );
  });
});

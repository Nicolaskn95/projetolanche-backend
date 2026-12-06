import { textoDoAvisoDeCancelamentoAoEntregador } from '../../../../../src/modulos/pedidos/dominio/mensagem-entregador-cancelamento';

describe('textoDoAvisoDeCancelamentoAoEntregador (RF28)', () => {
  it('leva a loja, o número do pedido e o motivo, sem dado do cliente', () => {
    expect(
      textoDoAvisoDeCancelamentoAoEntregador({
        loja: 'Lanche Ana',
        numero: 12,
        motivo: 'Cliente desistiu.',
      }),
    ).toBe(
      'Lanche Ana: a entrega do pedido #12 foi cancelada.\nMotivo: Cliente desistiu.',
    );
  });
});

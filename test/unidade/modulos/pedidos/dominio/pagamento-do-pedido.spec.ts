import {
  SITUACOES_PAGAMENTO_PIX,
  STATUS_PEDIDO,
} from '../../../../../src/contratos';
import {
  descricaoDaCobranca,
  pixParaCliente,
  type PagamentoPixDoPedido,
} from '../../../../../src/modulos/pedidos/dominio/pagamento-do-pedido';

const PENDENTE: PagamentoPixDoPedido = {
  provedor: 'mercado_pago',
  situacao: 'pendente',
  copiaECola: '00020126580014br.gov.bcb.pix',
  expiraEm: new Date('2026-11-21T22:15:00.000Z'),
};

describe('pixParaCliente (seção 11.16, "Saídas")', () => {
  it('aguardando pagamento com o pagamento pendente: o Copia e Cola e a validade', () => {
    expect(pixParaCliente('aguardando_pagamento', PENDENTE)).toEqual({
      copiaECola: PENDENTE.copiaECola,
      expiraEm: PENDENTE.expiraEm,
    });
  });

  it.each(SITUACOES_PAGAMENTO_PIX.filter((s) => s !== 'pendente'))(
    'aguardando pagamento com o pagamento %s: nada',
    (situacao) => {
      expect(
        pixParaCliente('aguardando_pagamento', { ...PENDENTE, situacao }),
      ).toBeNull();
    },
  );

  it.each(STATUS_PEDIDO.filter((s) => s !== 'aguardando_pagamento'))(
    'pedido em %s, mesmo com o pagamento pendente: nada',
    (status) => {
      expect(pixParaCliente(status, PENDENTE)).toBeNull();
    },
  );

  it('sem pagamento (Dinheiro ou Cartão na Entrega): nada', () => {
    expect(pixParaCliente('aguardando_pagamento', null)).toBeNull();
    expect(pixParaCliente('novo', null)).toBeNull();
  });
});

describe('descricaoDaCobranca (seção 11.16, passo 8b)', () => {
  it('só o nome da loja', () => {
    expect(descricaoDaCobranca('Lanche da Ana')).toBe(
      'Pedido na Lanche da Ana',
    );
  });
});

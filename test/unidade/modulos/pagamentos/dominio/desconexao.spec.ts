import {
  credenciaisServemAoPagamento,
  type ContaPix,
  desconexaoPermitida,
} from '../../../../../src/modulos/pagamentos/dominio/desconexao';

describe('desconexaoPermitida (E3-6 (b), seção 11.15)', () => {
  it('só sem pagamento pendente', () => {
    expect(desconexaoPermitida(0)).toBe(true);
    expect(desconexaoPermitida(1)).toBe(false);
    expect(desconexaoPermitida(7)).toBe(false);
  });
});

describe('credenciaisServemAoPagamento (seção 11.15, item 5; S5-2)', () => {
  const MP_1: ContaPix = { provedor: 'mercado_pago', idConta: 'conta-1' };

  it('só com o mesmo idConta no mesmo provedor', () => {
    expect(credenciaisServemAoPagamento(MP_1, MP_1)).toBe(true);
    expect(
      credenciaisServemAoPagamento({ ...MP_1, idConta: 'conta-2' }, MP_1),
    ).toBe(false);
  });

  it('o mesmo idConta em outro provedor é outra conta', () => {
    expect(
      credenciaisServemAoPagamento({ ...MP_1, provedor: 'pagbank' }, MP_1),
    ).toBe(false);
  });
});

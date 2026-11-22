import {
  credenciaisServemAoPagamento,
  desconexaoPermitida,
} from '../../../../../src/modulos/pagamentos/dominio/desconexao';

describe('desconexaoPermitida (E3-6 (b), seção 11.15)', () => {
  it('só sem pagamento pendente', () => {
    expect(desconexaoPermitida(0)).toBe(true);
    expect(desconexaoPermitida(1)).toBe(false);
    expect(desconexaoPermitida(7)).toBe(false);
  });
});

describe('credenciaisServemAoPagamento (seção 11.15, item 5)', () => {
  it('só com o mesmo idConta', () => {
    expect(credenciaisServemAoPagamento('conta-1', 'conta-1')).toBe(true);
    expect(credenciaisServemAoPagamento('conta-2', 'conta-1')).toBe(false);
  });
});

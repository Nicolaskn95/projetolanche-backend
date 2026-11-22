import {
  chaveIdempotenciaCobranca,
  expiracaoDaCobranca,
  vencimentoNoProvedor,
} from '../../../../../src/modulos/pagamentos/dominio/cobranca';

describe('cobrança PIX do pedido (seção 11.16, passo 8b)', () => {
  it('a chave do provedor junta a chave do pedido e o total: mesmo carrinho, mesma cobrança (RNF10)', () => {
    expect(chaveIdempotenciaCobranca('7c9e6679', 3500)).toBe('7c9e6679-3500');
    expect(chaveIdempotenciaCobranca('7c9e6679', 3600)).toBe('7c9e6679-3600');
  });

  it('vence 30 minutos depois do instante da criação (seção 5.4)', () => {
    expect(expiracaoDaCobranca(new Date('2026-11-21T22:00:00.000Z'))).toEqual(
      new Date('2026-11-21T22:30:00.000Z'),
    );
  });

  it('o provedor recebe o vencimento do pedido mais 1 minuto (decisão de 22/11)', () => {
    expect(vencimentoNoProvedor(new Date('2026-11-21T22:30:00.000Z'))).toEqual(
      new Date('2026-11-21T22:31:00.000Z'),
    );
  });
});

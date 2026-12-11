import {
  provedorDoEstado,
  validadeDoEstado,
} from '../../../../../src/modulos/pagamentos/dominio/estado-conexao';

describe('estado da conexão OAuth (seção 11.15; S5-1)', () => {
  it('o estado vale 10 minutos a partir do início da conexão', () => {
    expect(validadeDoEstado(new Date('2026-12-10T12:00:00.000Z'))).toEqual(
      new Date('2026-12-10T12:10:00.000Z'),
    );
  });

  it('o provedor gravado no estado vale; o estado de antes de haver mais de um provedor é do Mercado Pago', () => {
    expect(provedorDoEstado('pagbank')).toBe('pagbank');
    expect(provedorDoEstado('mercado_pago')).toBe('mercado_pago');
    expect(provedorDoEstado(undefined)).toBe('mercado_pago');
  });
});

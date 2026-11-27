import { numeroParaEnvio } from '../../../../../src/modulos/whatsapp/dominio/numero-whatsapp';

describe('numeroParaEnvio', () => {
  it('acrescenta 55 ao telefone de 11 dígitos', () => {
    expect(numeroParaEnvio('11987654321')).toBe('5511987654321');
  });

  it('acrescenta 55 ao telefone de 10 dígitos', () => {
    expect(numeroParaEnvio('1133334444')).toBe('551133334444');
  });

  it('não repete o 55 de um número que já o tem', () => {
    expect(numeroParaEnvio('5511987654321')).toBe('5511987654321');
  });

  it('ignora a formatação', () => {
    expect(numeroParaEnvio('(11) 98765-4321')).toBe('5511987654321');
  });

  it.each(['', '123', '119876543210', 'abc'])(
    '%p não é telefone brasileiro: null',
    (telefone) => {
      expect(numeroParaEnvio(telefone)).toBeNull();
    },
  );
});

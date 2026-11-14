import { converterSeExiste } from '../../../../src/compartilhado/banco/converter-se-existe';

describe('converterSeExiste', () => {
  it('converte o documento encontrado', () => {
    expect(converterSeExiste({ n: 2 }, (documento) => documento.n * 10)).toBe(
      20,
    );
  });

  it('devolve null quando o documento não existe, sem chamar a conversão', () => {
    const converter = jest.fn();

    expect(converterSeExiste(null, converter)).toBeNull();
    expect(converter).not.toHaveBeenCalled();
  });
});

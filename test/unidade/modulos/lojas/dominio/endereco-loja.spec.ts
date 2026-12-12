import type { EnderecoLoja } from '../../../../../src/contratos';
import { enderecoMudou } from '../../../../../src/modulos/lojas/dominio/endereco-loja';

const GRAVADO: EnderecoLoja = {
  cep: '01310100',
  logradouro: 'Avenida Paulista',
  numero: '1000',
  complemento: 'Loja 2',
  bairro: 'Bela Vista',
  cidade: 'São Paulo',
  uf: 'SP',
};

describe('enderecoMudou (S6-3)', () => {
  it('endereço idêntico não mudou', () => {
    expect(enderecoMudou(GRAVADO, { ...GRAVADO })).toBe(false);
  });

  it('o complemento não conta', () => {
    expect(enderecoMudou(GRAVADO, { ...GRAVADO, complemento: null })).toBe(
      false,
    );
    expect(enderecoMudou(GRAVADO, { ...GRAVADO, complemento: 'Sala 9' })).toBe(
      false,
    );
  });

  it.each([
    ['cep', '01310200'],
    ['logradouro', 'Rua Augusta'],
    ['numero', '1001'],
    ['bairro', 'Consolação'],
    ['cidade', 'Santos'],
    ['uf', 'RJ'],
  ] as const)('mudar o %s conta', (campo, valor) => {
    expect(enderecoMudou(GRAVADO, { ...GRAVADO, [campo]: valor })).toBe(true);
  });

  it('sem endereço gravado, qualquer endereço é novo', () => {
    expect(enderecoMudou(null, GRAVADO)).toBe(true);
  });
});

import { painelSomenteLeitura } from '../../../../src/compartilhado/autenticacao/painel-somente-leitura';

describe('painelSomenteLeitura', () => {
  it.each([
    ['teste', false],
    ['ativa', false],
    ['inadimplente', false],
    ['bloqueada', true],
  ] as const)('com a loja %s devolve %s', (situacao, esperado) => {
    expect(painelSomenteLeitura(situacao)).toBe(esperado);
  });
});

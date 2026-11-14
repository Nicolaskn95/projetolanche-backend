import {
  gravarSessaoAtual,
  lerSessaoAtual,
  type RequisicaoAutenticada,
} from '../../../../src/compartilhado/autenticacao/sessao-atual';

describe('sessão atual da requisição', () => {
  it('lê o conteúdo que a guarda gravou', () => {
    const requisicao = {} as RequisicaoAutenticada;
    const conteudo = {
      sub: '0000000000000000000000bb',
      papel: 'super_admin',
    } as const;

    gravarSessaoAtual(requisicao, conteudo);

    expect(lerSessaoAtual(requisicao)).toBe(conteudo);
  });

  it('falha alto quando a rota não passou pela guarda', () => {
    expect(() => lerSessaoAtual({} as RequisicaoAutenticada)).toThrow(
      'A rota não passou pela guarda do token de acesso.',
    );
  });
});

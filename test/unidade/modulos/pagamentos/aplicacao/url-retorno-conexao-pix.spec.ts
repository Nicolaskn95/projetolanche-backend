import { urlRetornoConexaoPix } from '../../../../../src/modulos/pagamentos/aplicacao/url-retorno-conexao-pix';

describe('urlRetornoConexaoPix', () => {
  it('junta a URL do front-end ao caminho de retorno do contrato', () => {
    expect(urlRetornoConexaoPix('https://app.exemplo.com')).toBe(
      'https://app.exemplo.com/painel/pagamentos/retorno',
    );
  });
});

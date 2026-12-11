import { ObterConfiguracaoPix } from '../../../../../src/modulos/pagamentos/aplicacao/casos-de-uso/obter-configuracao-pix.caso-de-uso';
import { ObterConfiguracaoPixDoCheckout } from '../../../../../src/modulos/pagamentos/aplicacao/casos-de-uso/obter-configuracao-pix-do-checkout.caso-de-uso';
import { catalogoCom } from '../../../../apoio/catalogo-provedores-pix';
import { ProvedorPixFalso } from '../../../../apoio/provedor-pix.falso';
import { RepositorioConfiguracaoPixMemoria } from '../../../../apoio/repositorio-configuracao-pix.memoria';

describe('definição de PIX para o checkout (R5-5)', () => {
  const catalogo = catalogoCom(
    new ProvedorPixFalso('mercado_pago', false),
    new ProvedorPixFalso('pagbank', true),
  );

  it.each([
    ['mercado_pago', false],
    ['pagbank', true],
  ] as const)(
    'provedor %s da plataforma: exigeCpfPagador %s, do adaptador dele',
    async (provedor, exige) => {
      const repositorio = new RepositorioConfiguracaoPixMemoria();
      repositorio.configuracao = { ativo: true, provedor };
      const caso = new ObterConfiguracaoPixDoCheckout(
        catalogo,
        new ObterConfiguracaoPix(repositorio),
      );

      expect(await caso.obter()).toEqual({
        ativo: true,
        provedor,
        exigeCpfPagador: exige,
      });
    },
  );
});

import { ProvedorIndisponivel } from '../../../../../../src/modulos/pagamentos/aplicacao/portas/provedor-pix.porta';
import { CatalogoProvedoresPixFixo } from '../../../../../../src/modulos/pagamentos/infraestrutura/saida/catalogo-provedores-pix.fixo';
import { ProvedorPixFalso } from '../../../../../apoio/provedor-pix.falso';

describe('CatalogoProvedoresPixFixo (S5-1)', () => {
  const mp = new ProvedorPixFalso('mercado_pago');
  const pagbank = new ProvedorPixFalso('pagbank');

  it('devolve o adaptador do nome pedido', () => {
    const catalogo = new CatalogoProvedoresPixFixo([mp, pagbank]);

    expect(catalogo.obter('mercado_pago')).toBe(mp);
    expect(catalogo.obter('pagbank')).toBe(pagbank);
  });

  it('provedor sem adaptador: lança ProvedorIndisponivel', () => {
    const catalogo = new CatalogoProvedoresPixFixo([mp]);

    expect(() => catalogo.obter('pagbank')).toThrow(ProvedorIndisponivel);
    expect(catalogo.obter('mercado_pago')).toBe(mp);
  });
});

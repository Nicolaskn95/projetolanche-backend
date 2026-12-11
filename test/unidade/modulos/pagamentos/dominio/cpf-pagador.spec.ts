import { ErroAplicacao } from '../../../../../src/compartilhado/erros/erro-aplicacao';
import { cpfParaCobranca } from '../../../../../src/modulos/pagamentos/dominio/cpf-pagador';

describe('CPF que vai ao provedor (R5-5, S5-11)', () => {
  it('provedor que exige e o CPF veio: repassa', () => {
    expect(cpfParaCobranca(true, '52998224725')).toBe('52998224725');
  });

  it.each([null, undefined])(
    'provedor que exige e o CPF é %s: CPF_PAGADOR_OBRIGATORIO no campo pagamento.cpf',
    (ausente) => {
      let erro: unknown;
      try {
        cpfParaCobranca(true, ausente);
      } catch (e) {
        erro = e;
      }
      expect(erro).toBeInstanceOf(ErroAplicacao);
      expect(erro).toMatchObject({
        codigo: 'CPF_PAGADOR_OBRIGATORIO',
        message: 'Informe o CPF para pagar com PIX.',
      });
      expect(JSON.stringify((erro as ErroAplicacao).detalhes)).toContain(
        'pagamento.cpf',
      );
    },
  );

  it.each(['52998224725', null, undefined])(
    'provedor que não exige: null mesmo com CPF enviado (%s)',
    (cpf) => {
      expect(cpfParaCobranca(false, cpf)).toBeNull();
    },
  );
});

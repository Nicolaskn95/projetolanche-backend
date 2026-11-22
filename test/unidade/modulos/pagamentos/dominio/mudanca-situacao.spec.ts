import {
  SITUACOES_PAGAMENTO_PIX,
  type SituacaoPagamentoPix,
} from '../../../../../src/contratos';
import { datasDaSituacao } from '../../../../../src/modulos/pagamentos/dominio/mudanca-situacao';

const EM = new Date('2026-11-21T22:05:00.000Z');

describe('datasDaSituacao (seção 4.11 do banco)', () => {
  it.each<[SituacaoPagamentoPix, string]>([
    ['aprovado', 'aprovadoEm'],
    ['estorno_pendente', 'estornoSolicitadoEm'],
    ['estornado', 'estornadoEm'],
    ['estorno_falhou', 'estornoFalhouEm'],
  ])('%s preenche só %s', (para, campo) => {
    expect(datasDaSituacao(para, EM)).toEqual({ [campo]: EM });
  });

  it.each<SituacaoPagamentoPix>(['pendente', 'expirado', 'cancelado'])(
    '%s não tem campo de data',
    (para) => {
      expect(datasDaSituacao(para, EM)).toEqual({});
    },
  );

  it('cobre toda situação do contrato', () => {
    expect(
      SITUACOES_PAGAMENTO_PIX.map(
        (s) => Object.keys(datasDaSituacao(s, EM)).length,
      ),
    ).toEqual([0, 1, 0, 0, 1, 1, 1]);
  });
});

import {
  SITUACOES_PAGAMENTO_PIX,
  type SituacaoPagamentoPix,
} from '../../../../../src/contratos';
import {
  decidirPagamentoConsultado,
  type DecisaoPagamento,
} from '../../../../../src/modulos/pagamentos/dominio/decisao-pagamento';
import type { SituacaoNoProvedor } from '../../../../../src/modulos/pagamentos/dominio/pagamento-pix';

const COBRADO = 3500;

function decidir(
  local: SituacaoPagamentoPix,
  situacao: SituacaoNoProvedor,
  valor = COBRADO,
): DecisaoPagamento {
  return decidirPagamentoConsultado(local, { situacao, valor }, COBRADO);
}

describe('decidirPagamentoConsultado (tabela da seção 11.17)', () => {
  it('pendente com o provedor aprovado no mesmo valor: confirmar', () => {
    expect(decidir('pendente', 'aprovado')).toBe('confirmar');
  });

  it.each<SituacaoPagamentoPix>(['expirado', 'cancelado'])(
    '%s com o provedor aprovado no mesmo valor: estornar o pagamento tardio (seção 5.4)',
    (local) => {
      expect(decidir(local, 'aprovado')).toBe('estornar_tardio');
    },
  );

  it('pendente com o provedor aprovado em outro valor: não confirma, só avisa a divergência', () => {
    expect(decidir('pendente', 'aprovado', COBRADO + 1)).toBe(
      'valor_divergente',
    );
    expect(decidir('pendente', 'aprovado', COBRADO - 1)).toBe(
      'valor_divergente',
    );
  });

  it.each<SituacaoPagamentoPix>(['expirado', 'cancelado'])(
    '%s com o provedor aprovado em outro valor: estornar o pagamento tardio (E3-7 b)',
    (local) => {
      expect(decidir(local, 'aprovado', COBRADO + 1)).toBe('estornar_tardio');
      expect(decidir(local, 'aprovado', COBRADO - 1)).toBe('estornar_tardio');
    },
  );

  it.each<SituacaoPagamentoPix>([
    'aprovado',
    'estorno_pendente',
    'estornado',
    'estorno_falhou',
  ])(
    '%s: notificação repetida não faz nada, com o mesmo ou outro valor (RNF10)',
    (local) => {
      expect(decidir(local, 'aprovado')).toBe('nada');
      expect(decidir(local, 'aprovado', COBRADO + 1)).toBe('nada');
    },
  );

  it.each<[SituacaoPagamentoPix, SituacaoNoProvedor]>(
    SITUACOES_PAGAMENTO_PIX.flatMap((local) =>
      (['pendente', 'estornado', 'outra'] as const).map(
        (situacao) =>
          [local, situacao] as [SituacaoPagamentoPix, SituacaoNoProvedor],
      ),
    ),
  )(
    '%s com o provedor em %s: nada, qualquer que seja o valor',
    (local, situacao) => {
      expect(decidir(local, situacao)).toBe('nada');
      expect(decidir(local, situacao, COBRADO + 1)).toBe('nada');
    },
  );
});

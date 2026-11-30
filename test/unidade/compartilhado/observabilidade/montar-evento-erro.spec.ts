import { montarEventoErro } from '../../../../src/compartilhado/observabilidade/montar-evento-erro';

const erro = { nome: 'Error', mensagem: 'falhou', pilha: 'pilha' };

describe('montarEventoErro', () => {
  it('leva tenantId, numeroPedido, fila e job como etiquetas de texto', () => {
    const evento = montarEventoErro('Falha.', erro, {
      tenantId: 'loja-1',
      numeroPedido: 42,
      fila: 'estornos-pix',
      job: 'estornar',
    });

    expect(evento).toEqual({
      mensagem: 'Falha.',
      erro,
      etiquetas: {
        tenantId: 'loja-1',
        numeroPedido: '42',
        fila: 'estornos-pix',
        job: 'estornar',
      },
    });
  });

  it('sem campos, sem etiquetas; numeroPedido 0 não some; superAdminId não vira etiqueta', () => {
    expect(montarEventoErro('x', erro, {}).etiquetas).toEqual({});
    expect(
      montarEventoErro('x', erro, { numeroPedido: 0, superAdminId: 'a' })
        .etiquetas,
    ).toEqual({ numeroPedido: '0' });
  });
});

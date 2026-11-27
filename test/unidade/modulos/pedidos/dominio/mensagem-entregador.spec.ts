import {
  textoDaMensagemEntregador,
  type DadosDaMensagemEntregador,
} from '../../../../../src/modulos/pedidos/dominio/mensagem-entregador';

const ENDERECO = {
  cep: '01234567',
  logradouro: 'Rua das Flores',
  numero: '123',
  complemento: 'Apto 4',
  pontoReferencia: 'perto da padaria',
  bairro: 'Centro',
  cidade: 'São Paulo',
  uf: 'SP' as const,
};

const DADOS: DadosDaMensagemEntregador = {
  loja: 'Lanche Ana',
  numero: 12,
  cliente: { nome: 'Maria Souza', whatsapp: '11987654321' },
  endereco: ENDERECO,
  formaPagamento: 'dinheiro',
  total: 4500,
  trocoPara: 5000,
};

const CABECALHO =
  'Lanche Ana: entrega do pedido #12\nCliente: Maria Souza, (11) 98765-4321\n';

describe('textoDaMensagemEntregador (seção 11.25, RF28)', () => {
  it('dinheiro com troco: endereço completo, referência, valor a cobrar e troco (seção 5.3)', () => {
    expect(textoDaMensagemEntregador(DADOS)).toBe(
      CABECALHO +
        'Endereço: Rua das Flores, 123, Apto 4 - Centro, São Paulo/SP - CEP 01234-567\n' +
        'Referência: perto da padaria\n' +
        'Cobrar: R$ 45,00 em dinheiro. Levar troco de R$ 5,00 (troco para R$ 50,00).',
    );
  });

  it('o troco é trocoPara - total', () => {
    const texto = textoDaMensagemEntregador({ ...DADOS, trocoPara: 10000 });

    expect(texto).toContain('Levar troco de R$ 55,00 (troco para R$ 100,00).');
  });

  it('dinheiro sem troco', () => {
    expect(textoDaMensagemEntregador({ ...DADOS, trocoPara: null })).toContain(
      'Cobrar: R$ 45,00 em dinheiro, sem troco.',
    );
  });

  it('cartão na entrega', () => {
    const texto = textoDaMensagemEntregador({
      ...DADOS,
      formaPagamento: 'cartao_entrega',
      trocoPara: null,
    });

    expect(texto).toMatch(/\nCobrar: R\$ 45,00 no cartão\.$/);
  });

  it('PIX pago: não cobrar', () => {
    const texto = textoDaMensagemEntregador({
      ...DADOS,
      formaPagamento: 'pix',
      trocoPara: null,
    });

    expect(texto).toMatch(/\nPago por PIX\. Não cobrar\.$/);
    expect(texto).not.toContain('Cobrar: R$');
  });

  it('sem complemento, referência e UF, essas partes não aparecem', () => {
    const texto = textoDaMensagemEntregador({
      ...DADOS,
      endereco: {
        ...ENDERECO,
        complemento: null,
        pontoReferencia: null,
        uf: null,
      },
    });

    expect(texto).toBe(
      CABECALHO +
        'Endereço: Rua das Flores, 123 - Centro, São Paulo - CEP 01234-567\n' +
        'Cobrar: R$ 45,00 em dinheiro. Levar troco de R$ 5,00 (troco para R$ 50,00).',
    );
  });

  it('telefone fixo de 10 dígitos: (DD) NNNN-NNNN', () => {
    const texto = textoDaMensagemEntregador({
      ...DADOS,
      cliente: { nome: 'Maria Souza', whatsapp: '1133334444' },
    });

    expect(texto).toContain('Cliente: Maria Souza, (11) 3333-4444\n');
  });
});

import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import {
  novaLoja,
  pastaCapa,
  pastaLogo,
} from '../../../../../src/modulos/lojas/dominio/loja';

describe('novaLoja', () => {
  it('cria a loja em teste, com horários vazios (fechada), a cor padrão, sem logo, telefone nem endereço, sem pausa, sem pedido mínimo e sem tempos estimados', () => {
    expect(novaLoja({ nome: 'Lanche do Zé', slug: 'lanche-do-ze' })).toEqual({
      nome: 'Lanche do Zé',
      slug: 'lanche-do-ze',
      corPrincipal: '#C2410C',
      padraoFundo: 'nenhum',
      estiloCabecalho: 'toldo',
      capaChave: null,
      logoChave: null,
      situacao: 'teste',
      telefone: null,
      endereco: null,
      pausada: false,
      pedidoMinimo: 0,
      tempoEstimadoEntregaMinutos: null,
      tempoEstimadoRetiradaMinutos: null,
      prazoAceiteMinutos: 15,
      faixasAceite: { percentualAmarelo: 20, percentualVermelho: 40 },
      modoEntrega: 'bairro',
      pontoLoja: null,
      faixasDistancia: [],
      provedorPix: null,
      horarios: {
        domingo: [],
        segunda: [],
        terca: [],
        quarta: [],
        quinta: [],
        sexta: [],
        sabado: [],
      },
    });
  });
});

describe('pastaLogo', () => {
  it('organiza o logo pelo tenantId (RNF17, seção 10)', () => {
    expect(pastaLogo(tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa'))).toBe(
      'aaaaaaaaaaaaaaaaaaaaaaaa/logo',
    );
  });
});

describe('pastaCapa', () => {
  it('organiza a capa pelo tenantId (RNF17)', () => {
    expect(pastaCapa(tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa'))).toBe(
      'aaaaaaaaaaaaaaaaaaaaaaaa/capa',
    );
  });
});

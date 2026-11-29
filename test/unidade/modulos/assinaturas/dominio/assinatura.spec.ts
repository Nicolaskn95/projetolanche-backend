import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import {
  assinaturaEmTeste,
  avisoGravado,
  fimDoTeste,
} from '../../../../../src/modulos/assinaturas/dominio/assinatura';

const LOJA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');

describe('assinatura em teste grátis (RF32)', () => {
  it('o teste termina 7 dias depois da criação da loja', () => {
    expect(fimDoTeste(new Date('2026-11-14T22:30:00.000Z'))).toEqual(
      new Date('2026-11-21T22:30:00.000Z'),
    );
  });

  it('a assinatura nasce sem plano, sem cobrança e sem Mercado Pago', () => {
    expect(
      assinaturaEmTeste(LOJA, new Date('2026-11-14T22:30:00.000Z')),
    ).toEqual({
      tenantId: LOJA,
      situacao: 'sem_assinatura',
      fimTeste: new Date('2026-11-21T22:30:00.000Z'),
      planoId: null,
      valorMensal: null,
      proximaCobrancaEm: null,
      idMercadoPago: null,
      vencimentoEm: new Date('2026-11-21T22:30:00.000Z'),
      avisoVencimentoEm: null,
    });
  });
});

describe('avisoGravado (seção 4.14, B48)', () => {
  it('documento sem o campo: nenhum aviso enviado', () => {
    expect(avisoGravado(undefined)).toBeNull();
  });

  it('com o campo: o vencimento do último aviso', () => {
    const aviso = new Date('2026-11-21T22:30:00.000Z');

    expect(avisoGravado(aviso)).toBe(aviso);
  });
});

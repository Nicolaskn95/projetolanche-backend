import { tenantDaSessao } from '../../../../src/compartilhado/tenant/tenant-atual.decorator';

describe('tenantDaSessao', () => {
  it('é o tenantId do token do lojista', () => {
    expect(
      tenantDaSessao({
        sub: '0000000000000000000000aa',
        papel: 'lojista',
        tenantId: '65a1b2c3d4e5f60718293a4b',
      }),
    ).toBe('65a1b2c3d4e5f60718293a4b');
  });

  it('recusa a sessão do Super Admin: rota com tenant exige acesso lojista', () => {
    expect(() =>
      tenantDaSessao({ sub: '0000000000000000000000bb', papel: 'super_admin' }),
    ).toThrow('TenantAtual só pode ser usado em rota com acesso lojista.');
  });
});

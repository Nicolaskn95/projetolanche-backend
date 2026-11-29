import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { EmailLojistaPorLojistasDaLoja } from '../../../../../../src/modulos/assinaturas/infraestrutura/saida/email-lojista.lojistas-da-loja';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');

describe('EmailLojistaPorLojistasDaLoja', () => {
  it('devolve o e-mail do lojista da loja, consultando só ela', async () => {
    const consultadas: unknown[] = [];
    const emails = new EmailLojistaPorLojistasDaLoja({
      listarPorLojas: (tenantIds) => {
        consultadas.push(tenantIds);
        return Promise.resolve([
          { tenantId: ANA, nome: 'Ana', email: 'ana@example.com' },
        ]);
      },
    });

    expect(await emails.obter(ANA)).toBe('ana@example.com');
    expect(consultadas).toEqual([[ANA]]);
  });

  it('loja sem lojista: null', async () => {
    const emails = new EmailLojistaPorLojistasDaLoja({
      listarPorLojas: () => Promise.resolve([]),
    });

    expect(await emails.obter(ANA)).toBeNull();
  });
});

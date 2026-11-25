import {
  WHATSAPP_LOJA_PADRAO,
  whatsappLojaDe,
} from '../../../../../src/modulos/lojas/dominio/whatsapp-loja';

const T0 = new Date('2026-11-22T10:00:00.000Z');
const T1 = new Date('2026-11-22T10:05:00.000Z');
const T2 = new Date('2026-11-22T10:10:00.000Z');

describe('whatsappLojaDe (seção 4.2, RF30)', () => {
  it('ausente ou nulo devolve o padrão desconectado com tudo nulo', () => {
    expect(whatsappLojaDe(undefined)).toEqual(WHATSAPP_LOJA_PADRAO);
    expect(whatsappLojaDe(null)).toEqual(WHATSAPP_LOJA_PADRAO);
  });

  it('objeto parcial de loja existente sem os campos novos preenche os faltantes com padrão/nulo', () => {
    expect(
      whatsappLojaDe({
        instancia: null,
        situacao: 'desconectado',
        numero: null,
        conectadoEm: undefined,
      }),
    ).toEqual(WHATSAPP_LOJA_PADRAO);
  });

  it('objeto completo preserva todos os campos gravados e descarta campos extras como tokenWebhookHash', () => {
    const completo = {
      instancia: 'loja-ana',
      situacao: 'conectado' as const,
      numero: '5511987654321',
      conectadoEm: T0,
      caiuEm: T1,
      atualizadoEm: T2,
    };

    expect(
      whatsappLojaDe({
        ...completo,
        tokenWebhookHash: 'hash-secreto',
      } as never),
    ).toEqual(completo);
  });
});

import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { NotificarQrCodeWhatsapp } from '../../../../../../src/modulos/whatsapp/aplicacao/casos-de-uso/notificar-qr-code-whatsapp.caso-de-uso';
import { ConexaoWhatsappLojaMemoria } from '../../../../../apoio/conexao-whatsapp-loja.memoria';
import { NotificadorWhatsappMemoria } from '../../../../../apoio/notificador-whatsapp.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const T0 = new Date('2026-11-22T10:00:00.000Z');

describe('NotificarQrCodeWhatsapp (RF30; seção 11.23)', () => {
  let lojas: ConexaoWhatsappLojaMemoria;
  let notificador: NotificadorWhatsappMemoria;
  let caso: NotificarQrCodeWhatsapp;

  beforeEach(() => {
    lojas = new ConexaoWhatsappLojaMemoria();
    notificador = new NotificadorWhatsappMemoria();
    caso = new NotificarQrCodeWhatsapp(lojas, notificador);
  });

  it('loja em conectando: emite whatsapp:atualizado com codigoQr e não altera o banco', async () => {
    lojas.registrar(ANA, {
      instancia: `loja-${ANA}`,
      situacao: 'conectando',
      atualizadoEm: T0,
    });

    await caso.executar(ANA, '2@qr-atualizado');

    expect(notificador.avisos).toEqual([
      {
        tenantId: ANA,
        conexao: {
          instancia: `loja-${ANA}`,
          situacao: 'conectando',
          numero: null,
          conectadoEm: null,
          caiuEm: null,
          atualizadoEm: T0,
        },
        codigoQr: '2@qr-atualizado',
      },
    ]);
    expect(lojas.lojas.get(ANA)?.atualizadoEm).toBe(T0);
  });

  it.each(['desconectado', 'conectado'] as const)(
    'loja em %s: nada é emitido',
    async (situacao) => {
      lojas.registrar(ANA, { situacao, atualizadoEm: T0 });

      await caso.executar(ANA, '2@qr-atrasado');

      expect(notificador.avisos).toEqual([]);
    },
  );

  it('loja inexistente: nada é emitido', async () => {
    await caso.executar(ANA, '2@qr-inexistente');

    expect(notificador.avisos).toEqual([]);
  });
});

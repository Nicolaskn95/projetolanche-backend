import { Logger } from '@nestjs/common';

import {
  cargaWhatsappAtualizadoSchema,
  eventoWhatsappAtualizado,
} from '../../../../../../src/contratos';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import type { WhatsappLoja } from '../../../../../../src/modulos/lojas/dominio/whatsapp-loja';
import { NotificadorWhatsappSocketio } from '../../../../../../src/modulos/whatsapp/infraestrutura/saida/notificador-whatsapp.socketio';
import { EmissorTempoRealMemoria } from '../../../../../apoio/emissor-tempo-real.memoria';
import { RegistroFalso } from '../../../../../apoio/registro.falso';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const T0 = new Date('2026-11-22T10:00:00.000Z');
const CONEXAO: WhatsappLoja = {
  instancia: `loja-${ANA}`,
  situacao: 'conectado',
  numero: '5511987654321',
  conectadoEm: T0,
  caiuEm: null,
  atualizadoEm: T0,
};

describe('NotificadorWhatsappSocketio (RF30, RNF13; seção 11.23)', () => {
  let emissor: EmissorTempoRealMemoria;
  let notificador: NotificadorWhatsappSocketio;
  let registro: RegistroFalso;

  beforeEach(() => {
    emissor = new EmissorTempoRealMemoria();
    notificador = new NotificadorWhatsappSocketio(emissor);
    registro = new RegistroFalso();
    Logger.overrideLogger(registro);
  });

  afterEach(() => {
    Logger.overrideLogger(false);
  });

  it('emite whatsapp:atualizado na sala da loja do canal /painel com a carga do contrato', () => {
    notificador.conexaoAtualizada(ANA, CONEXAO, null);

    expect(emissor.emitidos).toEqual([
      {
        namespace: '/painel',
        sala: `loja:${ANA}`,
        nomeEvento: 'whatsapp:atualizado',
        carga: {
          conexao: {
            situacao: 'conectado',
            numero: '5511987654321',
            conectadoEm: T0.toISOString(),
            caiuEm: null,
          },
          codigoQr: null,
        },
      },
    ]);
    expect(
      eventoWhatsappAtualizado.carga.parse(emissor.emitidos[0].carga),
    ).toEqual(cargaWhatsappAtualizadoSchema.parse(emissor.emitidos[0].carga));
  });

  it('emite QR Code quando informado', () => {
    const conectando: WhatsappLoja = {
      ...CONEXAO,
      situacao: 'conectando',
      conectadoEm: null,
    };

    notificador.conexaoAtualizada(ANA, conectando, '2@qr-novo');

    expect(
      cargaWhatsappAtualizadoSchema.parse(emissor.emitidos[0].carga),
    ).toEqual({
      conexao: {
        situacao: 'conectando',
        numero: '5511987654321',
        conectadoEm: null,
        caiuEm: null,
      },
      codigoQr: '2@qr-novo',
    });
  });

  it('RNF02 e RNF13: emissor que lança não sai do notificador; log traz tenantId sem QR Code nem número', () => {
    emissor.falhar = true;

    expect(() =>
      notificador.conexaoAtualizada(ANA, CONEXAO, '2@qr-secreto'),
    ).not.toThrow();
    expect(registro.erros).toEqual([
      expect.stringContaining(`"tenantId":"${ANA}"`),
    ]);
    expect(registro.erros[0]).toContain('whatsapp:atualizado');
    expect(registro.erros[0]).not.toContain('2@qr-secreto');
    expect(registro.erros[0]).not.toContain('5511987654321');
  });
});

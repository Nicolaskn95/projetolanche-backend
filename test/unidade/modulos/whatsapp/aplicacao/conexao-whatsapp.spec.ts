import { createHash } from 'node:crypto';

import { tenantIdDe } from '../../../../../src/compartilhado/tenant/tenant-id';
import type { WhatsappLoja } from '../../../../../src/modulos/lojas/dominio/whatsapp-loja';
import {
  conexaoWhatsappDe,
  hashTokenWebhook,
  nomeInstanciaWhatsapp,
  urlWebhookWhatsapp,
} from '../../../../../src/modulos/whatsapp/aplicacao/conexao-whatsapp';

const TENANT = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const T1 = new Date('2026-11-22T10:00:00.000Z');
const T2 = new Date('2026-11-22T11:00:00.000Z');

describe('conversões e identificadores da conexão WhatsApp (seções 11.21 e 11.22)', () => {
  it('conexaoWhatsappDe converte datas em ISO UTC e preserva campos nulos', () => {
    const desconectado: WhatsappLoja = {
      instancia: null,
      situacao: 'desconectado',
      numero: null,
      conectadoEm: null,
      caiuEm: null,
      atualizadoEm: null,
    };
    expect(conexaoWhatsappDe(desconectado)).toEqual({
      situacao: 'desconectado',
      numero: null,
      conectadoEm: null,
      caiuEm: null,
    });

    const conectado: WhatsappLoja = {
      instancia: 'loja-a',
      situacao: 'conectado',
      numero: '5511987654321',
      conectadoEm: T1,
      caiuEm: null,
      atualizadoEm: T1,
    };
    expect(conexaoWhatsappDe(conectado)).toEqual({
      situacao: 'conectado',
      numero: '5511987654321',
      conectadoEm: T1.toISOString(),
      caiuEm: null,
    });

    const caiu: WhatsappLoja = {
      instancia: 'loja-a',
      situacao: 'desconectado',
      numero: '5511987654321',
      conectadoEm: null,
      caiuEm: T2,
      atualizadoEm: T2,
    };
    expect(conexaoWhatsappDe(caiu)).toEqual({
      situacao: 'desconectado',
      numero: '5511987654321',
      conectadoEm: null,
      caiuEm: T2.toISOString(),
    });
  });

  it('nomeInstanciaWhatsapp forma loja-<tenantId>', () => {
    expect(nomeInstanciaWhatsapp(TENANT)).toBe('loja-aaaaaaaaaaaaaaaaaaaaaaaa');
  });

  it('hashTokenWebhook calcula o SHA-256 em hexadecimal', () => {
    const token = 'token-exemplo-43-caracteres-seguro-00000001';
    expect(hashTokenWebhook(token)).toBe(
      createHash('sha256').update(token).digest('hex'),
    );
  });

  it('urlWebhookWhatsapp combina EVOLUTION_URL_RETORNO e o caminho com o token', () => {
    expect(urlWebhookWhatsapp('https://api.exemplo.com', 'meu-token-123')).toBe(
      'https://api.exemplo.com/api/webhooks/whatsapp/evolution/meu-token-123',
    );
  });
});

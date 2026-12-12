import { z } from 'zod';

import type {
  EstadoConexaoProvedor,
  NotificacaoWhatsapp,
} from '../../aplicacao/portas/provedor-whatsapp.porta';

/**
 * Funções puras do formato da Evolution API v2.2.3 (seção 11.21). Só o adaptador as usa.
 */

const ESTADOS: Readonly<Record<string, EstadoConexaoProvedor>> = {
  open: 'aberta',
  connecting: 'conectando',
  close: 'fechada',
};

/** Estado da instância: 404 é `inexistente`; texto desconhecido ou ausente é `null` (não decide nada). */
export function estadoDaEvolution(
  statusHttp: number,
  estado: unknown,
): EstadoConexaoProvedor | null {
  if (statusHttp === 404) return 'inexistente';
  return typeof estado === 'string' ? ESTADOS[estado] || null : null;
}

/** Dígitos do `ownerJid`/`wuid` (`5511987654321:12@s.whatsapp.net`); `null` se não for um número. */
export function numeroDoJid(jid: unknown): string | null {
  if (typeof jid !== 'string') return null;
  const [usuario] = jid.split('@');
  const [numero] = usuario.split(':');
  return /^\d{10,15}$/.test(numero) ? numero : null;
}

const registroSchema = z.record(z.string(), z.unknown());

/** O valor como objeto de campos, ou `null` se for outra coisa (texto, lista, nulo). */
export function registroDe(valor: unknown): Record<string, unknown> | null {
  const registro = registroSchema.safeParse(valor);
  return registro.success ? registro.data : null;
}

function textoNaoVazio(valor: unknown): string | null {
  return typeof valor === 'string' && valor !== '' ? valor : null;
}

/** `QRCODE_UPDATED` e `qrcode.updated` são o mesmo evento. */
function nomeDoEvento(evento: unknown): string | null {
  return typeof evento === 'string'
    ? evento.toLowerCase().replaceAll('_', '.')
    : null;
}

/** Notificação da Evolution API; corpo que não é reconhecido vira `ignorar`, sem lançar. */
export function interpretarNotificacao(corpo: unknown): NotificacaoWhatsapp {
  const notificacao = registroDe(corpo);
  const instancia = textoNaoVazio(notificacao?.instance);
  if (notificacao === null || instancia === null) return { tipo: 'ignorar' };
  const evento = nomeDoEvento(notificacao.event);
  if (evento === 'connection.update') return { tipo: 'conexao', instancia };
  if (evento === 'qrcode.updated') {
    const codigoQr = textoNaoVazio(
      registroDe(registroDe(notificacao.data)?.qrcode)?.code,
    );
    if (codigoQr !== null) return { tipo: 'qr_code', instancia, codigoQr };
  }
  return { tipo: 'ignorar' };
}

/** Número da instância conectada, do `ownerJid` ou, na falta dele, do `wuid`. */
export function numeroDaInstancia(
  instancia: Record<string, unknown> | null,
): string | null {
  return numeroDoJid(instancia?.ownerJid) || numeroDoJid(instancia?.wuid);
}

/** Falhas antes de a conexão abrir: o pedido nem chegou à Evolution API. */
const FALHAS_DE_CONEXAO: readonly unknown[] = [
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'UND_ERR_CONNECT_TIMEOUT',
];

/** O erro do `fetch` garante que o texto não saiu? Na dúvida (tempo esgotado, conexão cortada), não. */
export function envioNaoSaiu(erro: unknown): boolean {
  const { cause } = Object(erro) as { cause?: { code?: unknown } | null };
  return FALHAS_DE_CONEXAO.includes(cause?.code);
}

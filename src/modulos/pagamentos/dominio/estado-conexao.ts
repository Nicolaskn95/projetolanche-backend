import type { ProvedorPix } from '../../../contratos';

const MINUTOS_VALIDADE_ESTADO = 10;
const MS_POR_MINUTO = 60_000;

/** O estado do OAuth vale 10 minutos a partir de quando a conexão começou (seção 11.15). */
export function validadeDoEstado(agora: Date): Date {
  return new Date(agora.getTime() + MINUTOS_VALIDADE_ESTADO * MS_POR_MINUTO);
}

/** O provedor do estado; o estado gravado antes de haver mais de um provedor não o tem e é do Mercado Pago. */
export function provedorDoEstado(
  gravado: ProvedorPix | undefined,
): ProvedorPix {
  return gravado === undefined ? 'mercado_pago' : gravado;
}

import type { SituacaoLoja } from '../../contratos';

/** Painel somente leitura (RF33; RF14 pela E6-2 a): vale só com a loja `bloqueada`, por falta de pagamento ou pelo Super Admin. */
export function painelSomenteLeitura(situacao: SituacaoLoja): boolean {
  return situacao === 'bloqueada';
}

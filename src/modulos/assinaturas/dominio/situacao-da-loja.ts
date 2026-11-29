import { FUSO_HORARIO_PADRAO, type SituacaoLoja } from '../../../contratos';
import { inicioDoDiaSeguinteNoFuso } from '../../../compartilhado/tempo/mes-civil';
import { bloqueioDe, type Assinatura } from './assinatura';

type DatasDaAssinatura = Pick<Assinatura, 'fimTeste' | 'vencimentoEm'>;

/**
 * E6-12 (b): a loja só fica sem pagamento às 00:00 de São Paulo do dia seguinte ao do vencimento;
 * até lá continua `teste` ou `ativa`, sem aviso nem e-mail.
 */
export function inicioSemPagamento(vencimentoEm: Date): Date {
  return inicioDoDiaSeguinteNoFuso(vencimentoEm, FUSO_HORARIO_PADRAO);
}

/** O vencimento ainda é o fim do teste: nenhum pagamento foi aprovado (seção 11.37). */
function venceNoFimDoTeste({
  fimTeste,
  vencimentoEm,
}: DatasDaAssinatura): boolean {
  return vencimentoEm.getTime() === fimTeste.getTime();
}

/** RF33, E6-8 (a), E6-12 (b): sem pagamento aprovado da cobrança de `vencimentoEm`. */
export function semPagamento(
  { vencimentoEm }: Pick<Assinatura, 'vencimentoEm'>,
  instante: Date,
): boolean {
  return instante >= inicioSemPagamento(vencimentoEm);
}

/**
 * Situação da loja num instante (seção 11.37; RF14, RF32, RF33; E6-1 (a), E6-4 (a), E6-7 (a),
 * E6-12 (b)). A primeira linha da tabela que vale decide: bloqueio do Super Admin; teste; mensalidade
 * paga; até as 00:00 do dia seguinte ao vencimento, como no vencimento; tolerância; bloqueio.
 */
export function situacaoDaLoja(
  datas: DatasDaAssinatura,
  bloqueadaPeloSuperAdmin: boolean,
  instante: Date,
): SituacaoLoja {
  if (bloqueadaPeloSuperAdmin) return 'bloqueada';
  if (instante < datas.fimTeste) return 'teste';
  if (instante < datas.vencimentoEm) return 'ativa';
  if (!semPagamento(datas, instante)) {
    return venceNoFimDoTeste(datas) ? 'teste' : 'ativa';
  }
  if (instante < bloqueioDe(datas.vencimentoEm)) return 'inadimplente';
  return 'bloqueada';
}

export type TipoAvisoVencimento = 'teste_vencido' | 'mensalidade_nao_paga';

/** O e-mail de aviso de um vencimento sem pagamento (job `aviso-assinatura`, seção 11.41). */
export interface AvisoDeVencimento {
  readonly tipo: TipoAvisoVencimento;
  readonly vencimentoEm: Date;
  readonly bloqueioEm: Date;
}

/**
 * E6-8 (a): um e-mail quando a loja fica sem pagamento, um por vencimento; `null` = não manda.
 * `teste_vencido` quando o vencimento é o fim do teste, senão `mensalidade_nao_paga`.
 */
export function avisoDeVencimento(
  assinatura: DatasDaAssinatura & Pick<Assinatura, 'avisoVencimentoEm'>,
  instante: Date,
): AvisoDeVencimento | null {
  if (!semPagamento(assinatura, instante)) return null;
  const { vencimentoEm, avisoVencimentoEm } = assinatura;
  if (avisoVencimentoEm?.getTime() === vencimentoEm.getTime()) return null;
  return {
    tipo: venceNoFimDoTeste(assinatura)
      ? 'teste_vencido'
      : 'mensalidade_nao_paga',
    vencimentoEm,
    bloqueioEm: bloqueioDe(vencimentoEm),
  };
}

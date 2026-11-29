import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import { novoVencimento } from '../../dominio/cobranca-mensal';
import type {
  CobrancaAssinatura,
  CobrancaConsultada,
  NotificacaoAssinatura,
} from '../portas/cobranca-assinatura.porta';
import type { RepositorioAssinaturas } from '../portas/repositorio-assinaturas.porta';
import type { RepositorioCobrancasAssinatura } from '../portas/repositorio-cobrancas-assinatura.porta';
import type { Reavaliacao } from './reavaliar-situacao-loja.caso-de-uso';
import {
  comCampos,
  type MensagemEstruturada,
} from '../../../../compartilhado/observabilidade/campos-registro';

interface Registro {
  warn(mensagem: string | MensagemEstruturada): void;
  error(mensagem: string | MensagemEstruturada): void;
}

/**
 * Job `notificacao-assinatura` (seção 11.36; RF32, RNF10). O corpo da notificação não decide nada:
 * tudo vem de consultar o Mercado Pago. A loja vem da assinatura gravada, achada pelo identificador
 * no Mercado Pago, nunca da notificação. Mercado Pago fora lança, e o BullMQ repete (RNF02).
 */
export class ProcessarNotificacaoAssinatura {
  constructor(
    private readonly cobranca: CobrancaAssinatura,
    private readonly assinaturas: RepositorioAssinaturas,
    private readonly cobrancas: RepositorioCobrancasAssinatura,
    private readonly reavaliar: Reavaliacao,
    private readonly registro: Registro,
  ) {}

  async executar({ tipo, idExterno }: NotificacaoAssinatura): Promise<void> {
    if (tipo === 'assinatura') {
      const gravada = await this.assinaturas.obterPorIdMercadoPago(idExterno);
      if (gravada === null) return;
      await this.relerAssinatura(gravada.tenantId, idExterno);
      await this.reavaliar.executar(gravada.tenantId);
      return;
    }
    await this.processarCobranca(idExterno);
  }

  /** Grava situação e próxima cobrança só na assinatura atual da loja; não mexe no vencimento. */
  private async relerAssinatura(
    tenantId: TenantId,
    idMercadoPago: string,
  ): Promise<Date | null> {
    const lida = await this.cobranca.consultarAssinatura(idMercadoPago);
    await this.assinaturas.gravarSituacaoMercadoPago(
      tenantId,
      idMercadoPago,
      lida,
    );
    return lida.proximaCobrancaEm;
  }

  private async processarCobranca(idCobranca: string): Promise<void> {
    const cobranca = await this.cobranca.consultarCobranca(idCobranca);
    const gravada = await this.assinaturas.obterPorIdMercadoPago(
      cobranca.idAssinatura,
    );
    if (gravada === null) {
      this.registro.error(
        `Cobrança ${idCobranca} da assinatura ${cobranca.idAssinatura} sem assinatura gravada.`,
      );
      return;
    }
    // Recusada, pendente ou outra não grava nada: a falta de pagamento é pela data (seção 11.37).
    if (cobranca.situacao !== 'aprovada') return;
    const { tenantId } = gravada;
    const { idAssinatura, valor, cobradaEm } = cobranca;
    await this.cobrancas.registrar({
      tenantId,
      idCobranca,
      idAssinatura,
      valor,
      cobradaEm,
    });
    if (cobranca.valor !== gravada.valorMensal) {
      this.registro.error(
        comCampos(
          `Mensalidade aprovada com valor diferente do assinado (assinado ${gravada.valorMensal}, aprovado ${cobranca.valor}).`,
          { tenantId },
        ),
      );
    }
    await this.avancarVencimento(tenantId, cobranca);
    await this.reavaliar.executar(tenantId);
  }

  /** Roda também com a cobrança já gravada: job repetido depois de falhar no meio (RNF10). */
  private async avancarVencimento(
    tenantId: TenantId,
    { idAssinatura, cobradaEm }: CobrancaConsultada,
  ): Promise<void> {
    const proxima = await this.relerAssinatura(tenantId, idAssinatura);
    const novo = novoVencimento(cobradaEm, proxima);
    if (!novo.pelaProximaCobranca) {
      this.registro.warn(
        comCampos(
          'Assinatura sem próxima cobrança posterior à paga: vencimento pela data da cobrança + 1 mês.',
          { tenantId },
        ),
      );
    }
    await this.assinaturas.avancarVencimento(tenantId, novo.vencimentoEm);
  }
}

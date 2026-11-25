import type { SituacaoWhatsapp } from '../../../contratos';

/**
 * Conexão do WhatsApp gravada na loja (`lojas.whatsapp`, ARQUITETURA-BANCO.md, seção 4.2; RF30).
 * Não traz o hash do token do webhook: ele só entra e sai pelos métodos próprios da porta.
 */
export interface WhatsappLoja {
  /** Nome da instância na Evolution API (`loja-<tenantId>`); `null` antes de criada. */
  readonly instancia: string | null;
  readonly situacao: SituacaoWhatsapp;
  /** Último número conectado, só dígitos com o código do país. */
  readonly numero: string | null;
  readonly conectadoEm: Date | null;
  /** Preenchido = a conexão caiu e o painel alerta (RF30). */
  readonly caiuEm: Date | null;
  /** Última mudança de situação; a gravação condicional (`gravarSituacao`) compara com ele. */
  readonly atualizadoEm: Date | null;
}

/** O que muda numa gravação de situação. */
export type NovaSituacaoWhatsapp = Pick<
  WhatsappLoja,
  'situacao' | 'numero' | 'conectadoEm' | 'caiuEm'
>;

/** A conexão de uma loja sem nenhum dado gravado (lojas anteriores à etapa 4 não têm os campos novos). */
export const WHATSAPP_LOJA_PADRAO: WhatsappLoja = {
  instancia: null,
  situacao: 'desconectado',
  numero: null,
  conectadoEm: null,
  caiuEm: null,
  atualizadoEm: null,
};

function escolher<T>(valor: T | undefined, padrao: T): T {
  return valor === undefined ? padrao : valor;
}

/**
 * Normaliza `lojas.whatsapp` lido do banco: lojas sem o campo ou sem os campos novos recebem os
 * valores padrão sem migração (ARQUITETURA-BANCO.md, seção 4.2), e o hash do token fica fora.
 */
export function whatsappLojaDe(
  gravado?: Partial<WhatsappLoja> | null,
): WhatsappLoja {
  if (!gravado) return WHATSAPP_LOJA_PADRAO;
  return {
    instancia: escolher(gravado.instancia, WHATSAPP_LOJA_PADRAO.instancia),
    situacao: escolher(gravado.situacao, WHATSAPP_LOJA_PADRAO.situacao),
    numero: escolher(gravado.numero, WHATSAPP_LOJA_PADRAO.numero),
    conectadoEm: escolher(
      gravado.conectadoEm,
      WHATSAPP_LOJA_PADRAO.conectadoEm,
    ),
    caiuEm: escolher(gravado.caiuEm, WHATSAPP_LOJA_PADRAO.caiuEm),
    atualizadoEm: escolher(
      gravado.atualizadoEm,
      WHATSAPP_LOJA_PADRAO.atualizadoEm,
    ),
  };
}

import type { SituacaoWhatsapp } from '../../../contratos';

/** O que a decisão precisa saber da conexão gravada na loja. */
export interface ConexaoAtualWhatsapp {
  readonly situacao: SituacaoWhatsapp;
  readonly numero: string | null;
  readonly conectadoEm: Date | null;
  readonly caiuEm: Date | null;
}

/** O que a Evolution API informou sobre a instância (porta `ProvedorWhatsapp.consultarConexao`). */
export interface ConexaoConsultadaWhatsapp {
  readonly estado: 'aberta' | 'conectando' | 'fechada' | 'inexistente';
  readonly numero: string | null;
}

export interface DecisaoConexaoWhatsapp {
  /** O que gravar na conexão da loja; `null` = nada a gravar. */
  readonly nova: ConexaoAtualWhatsapp | null;
  /** A instância sumiu da Evolution API: a loja deve esquecer o nome dela. */
  readonly limparInstancia: boolean;
}

const NADA: DecisaoConexaoWhatsapp = { nova: null, limparInstancia: false };

function conectou(
  atual: ConexaoAtualWhatsapp,
  numero: string | null,
  instante: Date,
): DecisaoConexaoWhatsapp {
  return {
    nova: {
      situacao: 'conectado',
      numero: numero === null ? atual.numero : numero,
      conectadoEm: instante,
      caiuEm: null,
    },
    limparInstancia: false,
  };
}

function mesmoNumero(atual: ConexaoAtualWhatsapp, numero: string | null) {
  return numero === null || numero === atual.numero;
}

/**
 * Tabela da seção 11.23 (RF30): a situação gravada, a consultada na Evolution API e o instante
 * decidem o que gravar. Quando uma conexão `conectado` cai, `caiuEm` marca o alerta; um QR Code
 * vencido sem leitura não é queda.
 */
export function decidirConexaoWhatsapp(
  atual: ConexaoAtualWhatsapp,
  consultada: ConexaoConsultadaWhatsapp,
  instante: Date,
): DecisaoConexaoWhatsapp {
  const { estado, numero } = consultada;
  if (estado === 'conectando') return NADA;
  const limparInstancia = estado === 'inexistente';
  if (estado === 'aberta') {
    if (atual.situacao !== 'conectado')
      return conectou(atual, numero, instante);
    return mesmoNumero(atual, numero)
      ? NADA
      : { nova: { ...atual, numero }, limparInstancia: false };
  }
  if (atual.situacao === 'desconectado') return { nova: null, limparInstancia };
  const caiuEm = atual.situacao === 'conectado' ? instante : atual.caiuEm;
  return {
    nova: {
      situacao: 'desconectado',
      numero: atual.numero,
      conectadoEm: null,
      caiuEm,
    },
    limparInstancia,
  };
}

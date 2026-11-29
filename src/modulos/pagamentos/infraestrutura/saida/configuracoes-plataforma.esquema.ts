import { Schema } from 'mongoose';

import type { ProvedorPix } from '../../../../contratos';

/** Coleção `configuracoes_plataforma` (ARQUITETURA-BANCO.md, seção 4.15). Sem `tenantId`: é da plataforma. */
export const MODELO_CONFIGURACOES_PLATAFORMA = 'ConfiguracaoPlataforma';
export const COLECAO_CONFIGURACOES_PLATAFORMA = 'configuracoes_plataforma';
export const CHAVE_CONFIGURACAO_PIX = 'pix';

export interface DocumentoConfiguracaoPlataforma {
  chave: string;
  ativo: boolean;
  provedor: ProvedorPix;
  atualizadoEm: Date;
}

export const configuracoesPlataformaEsquema =
  new Schema<DocumentoConfiguracaoPlataforma>(
    {
      chave: { type: String, required: true },
      ativo: { type: Boolean, required: true },
      provedor: { type: String, required: true },
      atualizadoEm: { type: Date, required: true },
    },
    { collection: COLECAO_CONFIGURACOES_PLATAFORMA, versionKey: false },
  );

configuracoesPlataformaEsquema.index({ chave: 1 }, { unique: true });

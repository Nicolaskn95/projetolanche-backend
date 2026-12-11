import type { ProvedorPix as NomeProvedorPix } from '../../../../contratos';
import type { ProvedorPix } from './provedor-pix.porta';

/**
 * Os adaptadores de provedor PIX que existem (seção 12.13, S5-1): quem precisa de um provedor pede
 * pelo nome. Nada aqui é por loja (RNF14).
 */
export interface CatalogoProvedoresPix {
  /** Lança `ProvedorIndisponivel` se o provedor não tem adaptador. */
  obter(nome: NomeProvedorPix): ProvedorPix;
}

export const CATALOGO_PROVEDORES_PIX = Symbol('CATALOGO_PROVEDORES_PIX');

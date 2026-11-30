import type { TenantId } from '../tenant/tenant-id';

/** A chave de imagem que uma loja guarda (o logo da loja ou a foto de um produto dela). */
export interface ReferenciaImagem {
  readonly tenantId: TenantId;
  readonly chave: string;
}

/**
 * Porta oferecida por quem guarda chaves de imagem (lojas: `logoChave`; cardápio: `fotoChave`) à
 * limpeza de imagens órfãs (RNF17). A leitura passa por todas as lojas, sem `tenantId`, de
 * propósito: é um comando de manutenção, não uma rota de loja.
 */
export interface ReferenciasImagens {
  listarDeTodasAsLojas(): Promise<readonly ReferenciaImagem[]>;
}

export const REFERENCIAS_IMAGENS_LOJAS = Symbol('REFERENCIAS_IMAGENS_LOJAS');
export const REFERENCIAS_IMAGENS_PRODUTOS = Symbol(
  'REFERENCIAS_IMAGENS_PRODUTOS',
);

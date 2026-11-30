import { idSchema } from '../../contratos';
import type { ObjetoArmazenado } from './armazenamento-imagens.porta';
import type { ReferenciaImagem } from './referencias-imagens.porta';

/** Um objeto recém-enviado ainda pode estar a caminho do banco (seção 11.50). */
export const IDADE_MINIMA_ORFA_MS = 24 * 60 * 60 * 1000;

/** O `tenantId` é o primeiro trecho da chave (seção 10); outro prefixo não é nosso, não se toca. */
function tenantDaChave(chave: string): string | null {
  const prefixo = /^([^/]+)\/./.exec(chave)?.[1];
  return idSchema.safeParse(prefixo).success ? (prefixo as string) : null;
}

export interface ImagemOrfa {
  readonly tenantId: string;
  readonly chave: string;
}

/**
 * Objetos de loja que nenhuma referência da mesma loja guarda e que têm mais de 24 h. Referência
 * de outra loja nunca protege a chave: a chave só vale sob o prefixo do dono.
 */
export function encontrarOrfas(
  objetos: readonly ObjetoArmazenado[],
  referencias: readonly ReferenciaImagem[],
  agora: Date,
): { lojasComObjetos: number; orfas: readonly ImagemOrfa[] } {
  const protegidas = new Set(
    referencias.map(({ tenantId, chave }) => `${tenantId}|${chave}`),
  );
  const lojas = new Set<string>();
  const orfas: ImagemOrfa[] = [];
  for (const { chave, modificadoEm } of objetos) {
    const tenantId = tenantDaChave(chave);
    if (tenantId === null) continue;
    lojas.add(tenantId);
    const antiga =
      agora.getTime() - modificadoEm.getTime() > IDADE_MINIMA_ORFA_MS;
    if (antiga && !protegidas.has(`${tenantId}|${chave}`)) {
      orfas.push({ tenantId, chave });
    }
  }
  return { lojasComObjetos: lojas.size, orfas };
}

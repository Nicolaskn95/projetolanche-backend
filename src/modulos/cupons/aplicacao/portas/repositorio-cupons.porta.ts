import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { Cupom, DadosCupom } from '../../dominio/cupom';

/** Cupons de uma loja. Todo método filtra pelo tenantId (RNF01, RNF08). */
export interface RepositorioCupons {
  /** Todos os cupons da loja, ativos e inativos, na ordem de cadastro. */
  listar(tenantId: TenantId): Promise<Cupom[]>;
  /** `null` se o cupom não existe nessa loja. */
  buscar(tenantId: TenantId, cupomId: string): Promise<Cupom | null>;
  /** O cupom da loja com este código já normalizado; `null` se não existe nessa loja. */
  buscarPorCodigo(tenantId: TenantId, codigo: string): Promise<Cupom | null>;
  /** Grava o cupom novo, ativo e com zero usos. Código repetido na loja: CUPOM_CODIGO_DUPLICADO. */
  inserir(tenantId: TenantId, dados: DadosCupom): Promise<Cupom>;
  /**
   * Troca os campos de `DadosCupom`, mantendo `ativo` e `usosRealizados`; `null` se o cupom não existe
   * nessa loja. Código de outro cupom da loja: CUPOM_CODIGO_DUPLICADO.
   */
  atualizar(
    tenantId: TenantId,
    cupomId: string,
    dados: DadosCupom,
  ): Promise<Cupom | null>;
  /** Devolve o cupom alterado; `null` se ele não existe nessa loja. */
  alterarAtivo(
    tenantId: TenantId,
    cupomId: string,
    ativo: boolean,
  ): Promise<Cupom | null>;
  /**
   * Soma um uso, só se o cupom está ativo e, com limite, ainda abaixo dele (atualização condicional,
   * seção 11.29). `false`: não coube.
   */
  somarUso(tenantId: TenantId, cupomId: string): Promise<boolean>;
  /** Desconta um uso, sem passar de zero; cupom inexistente nessa loja: nada a fazer. */
  descontarUso(tenantId: TenantId, cupomId: string): Promise<void>;
  /** Devolve o cupom excluído; `null` se ele não existe nessa loja. */
  excluir(tenantId: TenantId, cupomId: string): Promise<Cupom | null>;
}

export const REPOSITORIO_CUPONS = Symbol('REPOSITORIO_CUPONS');

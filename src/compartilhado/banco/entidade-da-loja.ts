/**
 * O documento lido de uma coleção da loja (`toObject({ flattenObjectIds: true })`) como entidade:
 * o `_id` em texto vira `id` e o `tenantId` sai, porque quem lê já o tem (está no filtro de toda
 * consulta, RNF01).
 */
export function entidadeDaLoja<O extends { _id: string; tenantId: unknown }>({
  _id,
  tenantId: _tenantId,
  ...entidade
}: O): Omit<O, '_id' | 'tenantId'> & { id: string } {
  return { ...entidade, id: _id };
}

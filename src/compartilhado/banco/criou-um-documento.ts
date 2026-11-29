import { atualizouUmDocumento } from './atualizou-um-documento';

/** Num upsert, diz se ele inseriu um documento novo (`upsertedCount`), e não só achou o existente. */
export function criouUmDocumento({
  upsertedCount,
}: {
  readonly upsertedCount: number;
}): boolean {
  return atualizouUmDocumento({ matchedCount: upsertedCount });
}

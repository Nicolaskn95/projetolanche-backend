import { aceitarChaveDuplicada } from '../../../../compartilhado/banco/chave-duplicada';
import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import type {
  CobrancaAprovada,
  RepositorioCobrancasAssinatura,
} from '../../aplicacao/portas/repositorio-cobrancas-assinatura.porta';
import type { DocumentoCobrancaAssinatura } from './cobrancas-assinatura.esquema';

/** Mensalidades aprovadas; o índice único de `idCobranca` faz a repetição contar uma vez (RNF10). */
export class RepositorioCobrancasAssinaturaMongodb
  extends RepositorioMongoose<DocumentoCobrancaAssinatura>
  implements RepositorioCobrancasAssinatura
{
  async registrar(cobranca: CobrancaAprovada): Promise<boolean> {
    return this.modelo
      .create(cobranca)
      .then(() => true)
      .catch((erro: unknown) => aceitarChaveDuplicada(erro, false));
  }
}

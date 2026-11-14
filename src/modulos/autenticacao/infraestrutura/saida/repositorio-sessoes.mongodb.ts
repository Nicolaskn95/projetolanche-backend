import { RepositorioMongoose } from '../../../../compartilhado/banco/repositorio-mongoose';
import type { RepositorioSessoes } from '../../aplicacao/portas/repositorio-sessoes.porta';
import type { SessaoNova } from '../../dominio/sessao';
import type { DocumentoSessao } from './sessoes.esquema';

export class RepositorioSessoesMongodb
  extends RepositorioMongoose<DocumentoSessao>
  implements RepositorioSessoes
{
  async criar(sessao: SessaoNova): Promise<void> {
    await this.modelo.create([sessao]);
  }
}

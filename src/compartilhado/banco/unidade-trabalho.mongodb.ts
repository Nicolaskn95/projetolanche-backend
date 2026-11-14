import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';

import type { UnidadeTrabalho } from './unidade-trabalho.porta';

/**
 * Transação do MongoDB. Com `transactionAsyncLocalStorage` ligado no BancoModule, toda operação
 * dos modelos Mongoose feita dentro do trabalho usa a sessão da transação sem recebê-la por parâmetro.
 * Erros transitórios do MongoDB repetem o trabalho (withTransaction do driver).
 */
@Injectable()
export class UnidadeTrabalhoMongodb implements UnidadeTrabalho {
  constructor(@InjectConnection() private readonly conexao: Connection) {}

  executar<T>(trabalho: () => Promise<T>): Promise<T> {
    return this.conexao.transaction(() => trabalho());
  }
}

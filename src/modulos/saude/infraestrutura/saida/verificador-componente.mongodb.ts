import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';

import type { VerificadorComponente } from '../../aplicacao/portas/verificador-componente.porta';

/** Verifica o MongoDB com o comando `ping`, pela conexão do Mongoose da aplicação. */
@Injectable()
export class VerificadorMongodb implements VerificadorComponente {
  constructor(@InjectConnection() private readonly conexao: Connection) {}

  async verificar(): Promise<void> {
    await this.conexao.getClient().db().admin().ping();
  }
}

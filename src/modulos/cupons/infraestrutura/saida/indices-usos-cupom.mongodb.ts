import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';

import {
  MODELO_USOS_CUPOM,
  type DocumentoUsoCupom,
} from './usos-cupom.esquema';

/**
 * Troca na subida o índice parcial de um uso por cliente de `usos_cupom` (etapa 7, B58, seção 4.15):
 * `syncIndexes` remove o índice cujo filtro mudou e cria o novo. Sem isso, o MongoDB recusa criar o
 * índice de mesmo nome com outro filtro e os usos anonimizados (RNF09) colidiriam no antigo.
 */
@Injectable()
export class IndicesUsosCupomMongodb implements OnModuleInit {
  constructor(
    @Inject(getModelToken(MODELO_USOS_CUPOM))
    private readonly modelo: Model<DocumentoUsoCupom>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.modelo.syncIndexes();
  }
}

import type { Provider } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';

/** Base dos repositórios MongoDB: recebem o modelo Mongoose da sua coleção. */
export abstract class RepositorioMongoose<D> {
  constructor(protected readonly modelo: Model<D>) {}
}

/** Liga a porta de um repositório ao adaptador MongoDB, injetando o modelo da coleção. */
export function provedorRepositorio<D>(
  porta: symbol,
  nomeModelo: string,
  Repositorio: new (modelo: Model<D>) => RepositorioMongoose<D>,
): Provider {
  return {
    provide: porta,
    inject: [getModelToken(nomeModelo)],
    useFactory: (modelo: Model<D>) => new Repositorio(modelo),
  };
}

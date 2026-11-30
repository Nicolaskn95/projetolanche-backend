import { Module } from '@nestjs/common';

import { CardapioModule } from '../../modulos/cardapio/cardapio.module';
import { LojasModule } from '../../modulos/lojas/lojas.module';
import { RELOGIO, type Relogio } from '../tempo/relogio.porta';
import {
  ARMAZENAMENTO_IMAGENS,
  type ArmazenamentoImagens,
} from './armazenamento-imagens.porta';
import { ImagensModule } from './imagens.module';
import { LimparImagensOrfas } from './limpar-imagens-orfas';
import {
  REFERENCIAS_IMAGENS_LOJAS,
  REFERENCIAS_IMAGENS_PRODUTOS,
  type ReferenciasImagens,
} from './referencias-imagens.porta';

/** Liga a limpeza de imagens órfãs (RNF17) às referências das lojas e dos produtos. */
@Module({
  imports: [ImagensModule, LojasModule, CardapioModule],
  providers: [
    {
      provide: LimparImagensOrfas,
      inject: [
        ARMAZENAMENTO_IMAGENS,
        REFERENCIAS_IMAGENS_LOJAS,
        REFERENCIAS_IMAGENS_PRODUTOS,
        RELOGIO,
      ],
      useFactory: (
        armazenamento: ArmazenamentoImagens,
        lojas: ReferenciasImagens,
        produtos: ReferenciasImagens,
        relogio: Relogio,
      ) =>
        new LimparImagensOrfas({
          armazenamento,
          referenciasLojas: lojas,
          referenciasProdutos: produtos,
          relogio,
        }),
    },
  ],
  exports: [LimparImagensOrfas],
})
export class LimpezaImagensModule {}

import { Controller } from '@nestjs/common';

import {
  rotaObterCardapioPublico,
  type CardapioPublico,
  type ParametrosLojaPublica,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { ObterCardapioPublico } from '../../aplicacao/casos-de-uso/obter-cardapio-publico.caso-de-uso';

/** Cardápio do cliente final (RF01, RF02); a loja vem só do slug do caminho (seção 5.3). */
@Controller()
export class CardapioPublicoControlador {
  constructor(private readonly cardapio: ObterCardapioPublico) {}

  @Rota(rotaObterCardapioPublico)
  obter(
    @Entrada(rotaObterCardapioPublico, 'parametros')
    { slug }: ParametrosLojaPublica,
  ): Promise<CardapioPublico> {
    return this.cardapio.obter(slug);
  }
}

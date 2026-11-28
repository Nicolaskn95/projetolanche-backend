import { Controller } from '@nestjs/common';

import {
  rotaValidarCupom,
  type CupomValidado,
  type ParametrosLojaPublica,
  type ValidarCupomEntrada,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { ValidarCupom } from '../../aplicacao/casos-de-uso/validar-cupom.caso-de-uso';

/** Validação do cupom no checkout (RF18); a loja vem só do slug do caminho (seção 5.3). */
@Controller()
export class CuponsPublicoControlador {
  constructor(private readonly cupons: ValidarCupom) {}

  @Rota(rotaValidarCupom)
  validar(
    @Entrada(rotaValidarCupom, 'parametros') { slug }: ParametrosLojaPublica,
    @Entrada(rotaValidarCupom, 'corpo') entrada: ValidarCupomEntrada,
  ): Promise<CupomValidado> {
    return this.cupons.validar(slug, entrada);
  }
}

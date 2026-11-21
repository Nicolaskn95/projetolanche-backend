import { Controller } from '@nestjs/common';

import {
  rotaConsultarCep,
  rotaListarBairrosAtendidos,
  type BairrosAtendidos,
  type ConsultaCep,
  type ParametrosConsultaCep,
  type ParametrosLojaPublica,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { EntregaPublica } from '../../aplicacao/casos-de-uso/entrega-publica.caso-de-uso';

/** Entrega vista pelo cliente final (RF11, RF16); a loja vem só do slug do caminho (seção 5.3). */
@Controller()
export class EntregaPublicaControlador {
  constructor(private readonly entrega: EntregaPublica) {}

  @Rota(rotaListarBairrosAtendidos)
  listarBairros(
    @Entrada(rotaListarBairrosAtendidos, 'parametros')
    { slug }: ParametrosLojaPublica,
  ): Promise<BairrosAtendidos> {
    return this.entrega.listarBairros(slug);
  }

  @Rota(rotaConsultarCep)
  consultarCep(
    @Entrada(rotaConsultarCep, 'parametros')
    { slug, cep }: ParametrosConsultaCep,
  ): Promise<ConsultaCep> {
    return this.entrega.consultarCep(slug, cep);
  }
}

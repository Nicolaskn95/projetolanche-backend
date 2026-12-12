import { Controller } from '@nestjs/common';

import {
  rotaCalcularEntregaRaio,
  rotaConsultarCepRaio,
  rotaLocalizarEnderecoEntrega,
  rotaObterEnderecoPorLocalizacao,
  type CalcularEntregaRaioEntrada,
  type CalculoEntregaRaio,
  type ConsultaCepRaio,
  type EnderecoPorLocalizacao,
  type LocalizacaoEntrega,
  type LocalizarEnderecoEntregaEntrada,
  type ObterEnderecoPorLocalizacaoEntrada,
  type ParametrosConsultaCepRaio,
  type ParametrosLojaPublica,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import {
  CalcularEntregaRaio,
  paraCalculoPublico,
} from '../../aplicacao/casos-de-uso/calcular-entrega-raio.caso-de-uso';
import { EntregaRaioPublica } from '../../aplicacao/casos-de-uso/entrega-raio-publica.caso-de-uso';

/**
 * Entrega por raio vista pelo cliente final (RF05, RF16, RF20; p4 a p6): a loja vem só do slug. As coordenadas
 * vêm só no corpo e nada aqui as registra (S6-6).
 */
@Controller()
export class EntregaRaioPublicaControlador {
  constructor(
    private readonly entrega: EntregaRaioPublica,
    private readonly calculo: CalcularEntregaRaio,
  ) {}

  @Rota(rotaConsultarCepRaio)
  consultarCep(
    @Entrada(rotaConsultarCepRaio, 'parametros')
    { slug, cep }: ParametrosConsultaCepRaio,
  ): Promise<ConsultaCepRaio> {
    return this.entrega.consultarCep(slug, cep);
  }

  @Rota(rotaLocalizarEnderecoEntrega)
  localizar(
    @Entrada(rotaLocalizarEnderecoEntrega, 'parametros')
    { slug }: ParametrosLojaPublica,
    @Entrada(rotaLocalizarEnderecoEntrega, 'corpo')
    { endereco }: LocalizarEnderecoEntregaEntrada,
  ): Promise<LocalizacaoEntrega> {
    return this.entrega.localizar(slug, endereco);
  }

  @Rota(rotaObterEnderecoPorLocalizacao)
  obterEndereco(
    @Entrada(rotaObterEnderecoPorLocalizacao, 'parametros')
    { slug }: ParametrosLojaPublica,
    @Entrada(rotaObterEnderecoPorLocalizacao, 'corpo')
    { coordenadas }: ObterEnderecoPorLocalizacaoEntrada,
  ): Promise<EnderecoPorLocalizacao> {
    return this.entrega.enderecoPorLocalizacao(slug, coordenadas);
  }

  /** O contrato expõe só `situacao` e `taxa`: distância, faixa e origem ficam para a criação do pedido (B84). */
  @Rota(rotaCalcularEntregaRaio)
  async calcular(
    @Entrada(rotaCalcularEntregaRaio, 'parametros')
    { slug }: ParametrosLojaPublica,
    @Entrada(rotaCalcularEntregaRaio, 'corpo')
    { pontoEntrega }: CalcularEntregaRaioEntrada,
  ): Promise<CalculoEntregaRaio> {
    return paraCalculoPublico(await this.calculo.calcular(slug, pontoEntrega));
  }
}

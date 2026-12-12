import { Controller } from '@nestjs/common';

import {
  rotaLocalizarEnderecoLoja,
  type LocalizacaoEnderecoLoja,
  type LocalizarEnderecoLojaEntrada,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { Entrada } from '../../../../compartilhado/validacao/entrada.decorator';
import { LocalizarEnderecoLoja } from '../../aplicacao/casos-de-uso/localizar-endereco-loja.caso-de-uso';

/**
 * Localiza o endereço da loja no mapa para o lojista conferir o pino (RF11, p11). Não grava nada: o ponto é
 * gravado com os dados da loja (p12). A sessão autentica a chamada; o endereço vem no corpo.
 */
@Controller()
export class LocalizacaoLojaControlador {
  constructor(private readonly localizacao: LocalizarEnderecoLoja) {}

  @Rota(rotaLocalizarEnderecoLoja)
  localizar(
    @Entrada(rotaLocalizarEnderecoLoja, 'corpo')
    { endereco }: LocalizarEnderecoLojaEntrada,
  ): Promise<LocalizacaoEnderecoLoja> {
    return this.localizacao.localizar(endereco);
  }
}

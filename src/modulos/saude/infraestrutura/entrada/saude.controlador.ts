import { Controller, Res } from '@nestjs/common';
import type { Response } from 'express';

import {
  rotaConsultarSaude,
  STATUS_HTTP_SAUDE_INOPERANTE,
  type SaudeSaida,
} from '../../../../contratos';
import { Rota } from '../../../../compartilhado/rotas/rota.decorator';
import { ConsultarSaude } from '../../aplicacao/casos-de-uso/consultar-saude.caso-de-uso';

function statusHttp(saude: SaudeSaida): number {
  return saude.situacao === 'operante'
    ? rotaConsultarSaude.saida.status
    : STATUS_HTTP_SAUDE_INOPERANTE;
}

@Controller()
export class SaudeControlador {
  constructor(private readonly consultarSaude: ConsultarSaude) {}

  /** Responde direto pelo Express porque o status (200 ou 503) depende do resultado. */
  @Rota(rotaConsultarSaude)
  async consultar(@Res() resposta: Response): Promise<void> {
    const saude = await this.consultarSaude.executar();
    resposta.status(statusHttp(saude)).json(saude);
  }
}

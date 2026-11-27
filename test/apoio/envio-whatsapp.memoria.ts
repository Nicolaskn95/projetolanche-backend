import type { TenantId } from '../../src/compartilhado/tenant/tenant-id';
import type {
  EnvioWhatsapp,
  ResultadoEnvioWhatsapp,
} from '../../src/modulos/whatsapp/aplicacao/portas/envio-whatsapp.porta';

/** Guarda os envios pedidos, sem Evolution API; o resultado é escolhido pelo teste. */
export class EnvioWhatsappMemoria implements EnvioWhatsapp {
  readonly envios: { tenantId: TenantId; telefone: string; texto: string }[] =
    [];

  resultado: ResultadoEnvioWhatsapp = 'enviada';

  enviar(
    tenantId: TenantId,
    telefone: string,
    texto: string,
  ): Promise<ResultadoEnvioWhatsapp> {
    this.envios.push({ tenantId, telefone, texto });
    return Promise.resolve(this.resultado);
  }
}

import type { Redis } from 'ioredis';

import type { TenantId } from '../../../../compartilhado/tenant/tenant-id';
import type { Relogio } from '../../../../compartilhado/tempo/relogio.porta';
import type { CadenciaEnvio } from '../../aplicacao/portas/cadencia-envio.porta';
import { INTERVALO_ENVIO_MS, type Sorteio } from '../../dominio/ritmo-envio';

/**
 * Num único passo atômico: o horário é o próximo livre da loja (ou agora, se já passou), e o
 * seguinte fica um intervalo depois. A chave some sozinha quando a loja para de enviar.
 */
const SCRIPT_RESERVAR = `
local agora = tonumber(ARGV[1])
local intervalo = tonumber(ARGV[2])
local horario = math.max(agora, tonumber(redis.call('GET', KEYS[1]) or '0'))
local proximo = horario + intervalo
redis.call('SET', KEYS[1], string.format('%.0f', proximo), 'PX', proximo - agora)
return horario
`;

/** Horários de envio por loja no Redis da aplicação (RNF04). */
export class CadenciaEnvioRedis implements CadenciaEnvio {
  constructor(
    private readonly redis: Redis,
    private readonly relogio: Relogio,
    private readonly sortear: Sorteio,
  ) {}

  async reservar(tenantId: TenantId): Promise<Date> {
    const horario = await this.redis.eval(
      SCRIPT_RESERVAR,
      1,
      `whatsapp:cadencia:${tenantId}`,
      this.relogio.agora().getTime(),
      this.sortear(INTERVALO_ENVIO_MS),
    );
    return new Date(Number(horario));
  }
}

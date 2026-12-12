import { Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';

import { NumerosSemWhatsappRedis } from '../../../../../../src/modulos/whatsapp/infraestrutura/saida/numeros-sem-whatsapp.redis';
import { RegistroFalso } from '../../../../../apoio/registro.falso';

const NUMERO = '5513999990000';

describe('NumerosSemWhatsappRedis com o Redis fora do ar (RNF04)', () => {
  let registro: RegistroFalso;
  const falhar = (): Promise<never> => Promise.reject(new Error('Redis fora'));
  const numeros = new NumerosSemWhatsappRedis({
    get: falhar,
    set: falhar,
  } as unknown as Redis);

  beforeEach(() => {
    registro = new RegistroFalso();
    Logger.overrideLogger(registro);
  });
  afterEach(() => {
    Logger.overrideLogger(false);
  });

  it('não lança: na dúvida o número segue para o provedor', async () => {
    await expect(numeros.contem(NUMERO)).resolves.toBe(false);
    await expect(numeros.registrar(NUMERO)).resolves.toBeUndefined();
  });

  it('registra a falha sem o telefone (RNF13)', async () => {
    await numeros.contem(NUMERO);

    expect(registro.erros).toEqual([
      expect.stringContaining('Falha no cache de números sem WhatsApp.'),
    ]);
    expect(registro.erros[0]).not.toContain(NUMERO);
  });
});

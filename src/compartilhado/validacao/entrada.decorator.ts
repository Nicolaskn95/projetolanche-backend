import { Body, Param, Query, type PipeTransform } from '@nestjs/common';
import type { ZodType } from 'zod';

import type { DefinicaoRota, EntradaRota } from '../../contratos';

/** Parte da entrada de uma rota que chega validada ao controlador. */
export type ParteEntrada = keyof Pick<
  EntradaRota,
  'corpo' | 'parametros' | 'consulta'
>;

const DECORADOR_NEST = { corpo: Body, parametros: Param, consulta: Query };

/**
 * Converte a entrada com o esquema do contrato. Um ZodError vira VALIDACAO no filtro global,
 * com um detalhe por problema (ARQUITETURA.md, seção 6).
 */
class ValidacaoZod implements PipeTransform {
  constructor(private readonly esquema: ZodType) {}

  transform(valor: unknown): unknown {
    return this.esquema.parse(valor);
  }
}

/**
 * Entrega ao parâmetro do controlador a parte da entrada já validada pelo esquema da rota:
 * `@Entrada(rotaXxx, 'corpo') corpo: XxxEntrada`.
 */
export function Entrada(
  rota: DefinicaoRota,
  parte: ParteEntrada,
): ParameterDecorator {
  const esquema = rota.entrada[parte];
  if (esquema === undefined) {
    throw new Error(
      `A rota ${rota.metodo} ${rota.caminho} não declara entrada.${parte}.`,
    );
  }
  return DECORADOR_NEST[parte](new ValidacaoZod(esquema));
}

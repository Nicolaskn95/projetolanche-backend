import { fabricaErro } from '../../../compartilhado/erros/erro-aplicacao';
import { normalizarLugar, type LugarNormalizado } from './nome-lugar';

/**
 * Zona de entrega (ARQUITETURA-BANCO.md, seção 4.8): um bairro de uma cidade atendido pela loja,
 * com a taxa fixa do Delivery em centavos, que pode ser zero (RF11).
 */
export interface ZonaEntrega {
  readonly id: string;
  readonly cidade: string;
  readonly bairro: string;
  readonly taxa: number;
}

/** O que se grava de uma zona: o que o lojista digitou e o lugar normalizado para comparar. */
export interface DadosZonaEntrega extends Omit<ZonaEntrega, 'id'> {
  readonly lugar: LugarNormalizado;
}

export function dadosZonaEntrega({
  cidade,
  bairro,
  taxa,
}: Omit<ZonaEntrega, 'id'>): DadosZonaEntrega {
  return { cidade, bairro, taxa, lugar: normalizarLugar(cidade, bairro) };
}

/** Zona inexistente e zona de outra loja respondem igual (ARQUITETURA.md, seção 6). */
export const zonaEntregaNaoEncontrada = fabricaErro(
  'ZONA_ENTREGA_NAO_ENCONTRADA',
  'Zona de entrega não encontrada.',
);

/** Com duas zonas iguais a comparação do RF11 não teria uma taxa única (ARQUITETURA.md, 11.9). */
export const zonaEntregaDuplicada = fabricaErro(
  'ZONA_ENTREGA_DUPLICADA',
  'Este bairro já está cadastrado nesta cidade.',
);

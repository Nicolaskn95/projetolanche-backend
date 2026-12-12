import type { EnderecoLoja } from '../../../contratos';

/**
 * O endereço mudou de lugar? Compara cep, logradouro, numero, bairro, cidade e uf; o complemento
 * não conta (S6-3), porque não move o ponto da loja. Sem endereço gravado, qualquer um é novo.
 */
export function enderecoMudou(
  gravado: EnderecoLoja | null,
  novo: EnderecoLoja,
): boolean {
  if (gravado === null) return true;
  return (
    gravado.cep !== novo.cep ||
    gravado.logradouro !== novo.logradouro ||
    gravado.numero !== novo.numero ||
    gravado.bairro !== novo.bairro ||
    gravado.cidade !== novo.cidade ||
    gravado.uf !== novo.uf
  );
}

import type { ConexaoProvedorPix } from '../../../contratos';
import {
  situacaoConexaoPix,
  type ConexaoPix,
} from '../../lojas/dominio/conexao-pix';

/** A situação da conexão como o painel a vê (seção 11.15); sem conexão, provedor e data são `null`. */
export function conexaoProvedorPixDe(
  conexao: ConexaoPix | null,
): ConexaoProvedorPix {
  if (conexao === null) {
    return { situacao: 'desconectado', provedor: null, conectadoEm: null };
  }
  return {
    situacao: situacaoConexaoPix(conexao),
    provedor: conexao.provedor,
    conectadoEm: conexao.conectadoEm.toISOString(),
  };
}

import { fabricaErroDeCampo } from '../../../compartilhado/erros/erro-de-campo';
import { ErroAplicacao } from '../../../compartilhado/erros/erro-aplicacao';

export const slugIndisponivel = fabricaErroDeCampo(
  'SLUG_INDISPONIVEL',
  'Este endereço já está em uso por outra loja. Escolha outro.',
  'slug',
  'Este endereço já está em uso.',
);

/** Um detalhe por faixa em conflito, com o caminho da faixa na entrada (`horarios.sexta.0`). */
export function horariosSobrepostos(
  faixas: readonly { readonly dia: string; readonly indice: number }[],
): ErroAplicacao {
  return new ErroAplicacao(
    'HORARIOS_SOBREPOSTOS',
    'Há faixas de horário que se sobrepõem. Ajuste as faixas destacadas.',
    faixas.map(({ dia, indice }) => ({
      campo: `horarios.${dia}.${indice}`,
      mensagem: 'Esta faixa se sobrepõe a outra faixa.',
    })),
  );
}

/** Endereço novo, no modo raio, sem o ponto confirmado: nada é gravado (RF11, p12). */
export const pontoLojaObrigatorio = fabricaErroDeCampo(
  'PONTO_LOJA_OBRIGATORIO',
  'Confirme no mapa o ponto da loja para salvar o novo endereço.',
  'pontoLoja',
  'Confirme o ponto da loja no mapa.',
);

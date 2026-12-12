import type {
  Coordenadas,
  EnderecoEntrega,
  FormaPagamento,
} from '../../../contratos';
import { formatarReais } from '../../../compartilhado/formatacao/reais';

/** O que o texto da mensagem ao entregador usa, já lido do pedido e da loja (seção 11.25). */
export interface DadosDaMensagemEntregador {
  readonly loja: string;
  readonly numero: number;
  readonly cliente: { readonly nome: string; readonly whatsapp: string };
  readonly endereco: EnderecoEntrega;
  readonly formaPagamento: FormaPagamento;
  readonly total: number;
  /** Só no Dinheiro; `null` = sem troco (seção 5.3). */
  readonly trocoPara: number | null;
  /** O Ponto de entrega do modo raio; `null` no modo bairro, em pedido antigo ou com dados excluídos (p24). */
  readonly pontoEntrega: Coordenadas | null;
}

/** `(DD) NNNNN-NNNN` ou `(DD) NNNN-NNNN`, de dígitos já validados na entrada. */
function telefoneFormatado(digitos: string): string {
  const corte = digitos.length - 4;
  return `(${digitos.slice(0, 2)}) ${digitos.slice(2, corte)}-${digitos.slice(corte)}`;
}

function enderecoEmLinha(e: EnderecoEntrega): string {
  const rua = [e.logradouro, e.numero, e.complemento]
    .filter((parte) => parte !== null)
    .join(', ');
  const cidade = e.uf === null ? e.cidade : `${e.cidade}/${e.uf}`;
  const cep = `${e.cep.slice(0, 5)}-${e.cep.slice(5)}`;
  return `${rua} - ${e.bairro}, ${cidade} - CEP ${cep}`;
}

/** Link do mapa no ponto de entrega (S6-11): 6 casas, ponto decimal. */
function linhaDoMapa({ latitude, longitude }: Coordenadas): string {
  return `Mapa: https://www.google.com/maps/search/?api=1&query=${latitude.toFixed(6)},${longitude.toFixed(6)}`;
}

/** "Cobrar", pela forma de pagamento (seção 11.25; troco da seção 5.3). */
function linhaDeCobranca({
  formaPagamento,
  total,
  trocoPara,
}: DadosDaMensagemEntregador): string {
  const valor = formatarReais(total);
  if (formaPagamento === 'pix') return 'Pago por PIX. Não cobrar.';
  if (formaPagamento === 'cartao_entrega') return `Cobrar: ${valor} no cartão.`;
  if (trocoPara === null) return `Cobrar: ${valor} em dinheiro, sem troco.`;
  return (
    `Cobrar: ${valor} em dinheiro. ` +
    `Levar troco de ${formatarReais(trocoPara - total)} (troco para ${formatarReais(trocoPara)}).`
  );
}

/** O texto do despacho ao motoboy: endereço, cliente, valor a cobrar e troco (RF28, seção 11.25). */
export function textoDaMensagemEntregador(
  dados: DadosDaMensagemEntregador,
): string {
  const { loja, numero, cliente, endereco } = dados;
  const linhas = [
    `${loja}: entrega do pedido #${numero}`,
    `Cliente: ${cliente.nome}, ${telefoneFormatado(cliente.whatsapp)}`,
    `Endereço: ${enderecoEmLinha(endereco)}`,
    ...(endereco.pontoReferencia === null
      ? []
      : [`Referência: ${endereco.pontoReferencia}`]),
    ...(dados.pontoEntrega === null ? [] : [linhaDoMapa(dados.pontoEntrega)]),
    linhaDeCobranca(dados),
  ];
  return linhas.join('\n');
}

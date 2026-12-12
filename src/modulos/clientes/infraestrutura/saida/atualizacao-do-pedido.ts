import type { PedidoDoCliente } from '../../aplicacao/portas/repositorio-clientes.porta';
import type { PontoDoEndereco } from '../../dominio/enderecos';

/** O endereço salvo com o mesmo CEP, número e complemento (`null` casa com ausente). */
function filtroDoRepetido({ cep, numero, complemento }: PontoDoEndereco) {
  return {
    'repetido.cep': cep,
    'repetido.numero': numero,
    'repetido.complemento': complemento,
  };
}

/** Só no endereço repetido: troca o ponto do salvo (S6-10). */
function pontoDoRepetido(ponto: PontoDoEndereco | null) {
  return ponto === null
    ? {}
    : { 'enderecos.$[repetido].pontoEntrega': ponto.pontoEntrega };
}

/** Só com endereço novo: `$push` e `$set` no mesmo array conflitam, e o pedido faz um ou outro. */
function enderecosNovosDoPedido(novos: PedidoDoCliente['enderecosNovos']) {
  return novos.length === 0
    ? {}
    : { $push: { enderecos: { $each: [...novos] } } };
}

/** O que um pedido muda no cliente (RF04, RF16, p13). */
export function atualizacaoDoPedido(pedido: PedidoDoCliente) {
  return {
    $set: {
      nome: pedido.nome,
      ultimoPedidoEm: pedido.ultimoPedidoEm,
      ...pontoDoRepetido(pedido.pontoDoRepetido),
    },
    $inc: { totalPedidos: 1 },
    ...enderecosNovosDoPedido(pedido.enderecosNovos),
  };
}

/** O filtro do elemento do array que a atualização do ponto usa. */
export function opcoesDoPedido({ pontoDoRepetido }: PedidoDoCliente) {
  return pontoDoRepetido === null
    ? {}
    : { arrayFilters: [filtroDoRepetido(pontoDoRepetido)] };
}

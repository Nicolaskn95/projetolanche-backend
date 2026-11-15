import { produtoSchema } from '../../../../../../src/contratos';
import { tenantIdDe } from '../../../../../../src/compartilhado/tenant/tenant-id';
import { TrocarFotoProduto } from '../../../../../../src/modulos/cardapio/aplicacao/casos-de-uso/trocar-foto-produto.caso-de-uso';
import {
  produtoNoPainel,
  type Produto,
} from '../../../../../../src/modulos/cardapio/dominio/produto';
import {
  gravacaoImagensEmMemoria,
  URL_IMAGENS_TESTE,
} from '../../../../../apoio/gravacao-imagens.memoria';
import { RepositorioProdutosMemoria } from '../../../../../apoio/repositorio-produtos.memoria';

const ANA = tenantIdDe('aaaaaaaaaaaaaaaaaaaaaaaa');
const BETO = tenantIdDe('bbbbbbbbbbbbbbbbbbbbbbbb');
const PNG = {
  buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
};
const naoEncontrado = { codigo: 'PRODUTO_NAO_ENCONTRADO' };

describe('TrocarFotoProduto (RF08, RNF17)', () => {
  let produtos: RepositorioProdutosMemoria;
  let imagens: ReturnType<typeof gravacaoImagensEmMemoria>;
  let trocar: TrocarFotoProduto;
  let burger: Produto;
  let pizzaDeBeto: Produto;

  const novo = (tenantId: typeof ANA, nome: string) =>
    produtos.inserir(tenantId, {
      categoriaId: 'cccccccccccccccccccccccc',
      nome,
      descricao: '',
      preco: 2500,
      esgotado: false,
      ordem: 0,
      gruposOpcoesIds: [],
      fotoChave: null,
    });
  const chaves = () => [...imagens.armazenamento.arquivos.keys()].sort();
  const fotoDe = async (tenantId: typeof ANA, produto: Produto) =>
    (await produtos.buscar(tenantId, produto.id))?.fotoChave;

  beforeEach(async () => {
    produtos = new RepositorioProdutosMemoria();
    imagens = gravacaoImagensEmMemoria();
    trocar = new TrocarFotoProduto(produtos, imagens.gravacao);
    burger = await novo(ANA, 'X-Burger');
    pizzaDeBeto = await novo(BETO, 'Pizza');
  });

  describe('enviar', () => {
    it('grava em <tenantId>/produtos/<produtoId>/<aleatório>.webp e devolve o produto com a fotoUrl', async () => {
      const saida = await trocar.enviar(ANA, burger.id, PNG);

      const chave = `${ANA}/produtos/${burger.id}/id1.webp`;
      expect(chaves()).toEqual([chave]);
      expect(produtoSchema.parse(saida)).toEqual(saida);
      expect(saida).toEqual({
        ...produtoNoPainel(burger, imagens.gravacao),
        fotoUrl: `${URL_IMAGENS_TESTE}/${chave}`,
      });
      expect(await fotoDe(ANA, burger)).toBe(chave);
    });

    it('trocar a foto grava em chave nova e remove o arquivo anterior', async () => {
      await trocar.enviar(ANA, burger.id, PNG);
      await trocar.enviar(BETO, pizzaDeBeto.id, PNG);

      const saida = await trocar.enviar(ANA, burger.id, PNG);

      expect(saida.fotoUrl).toBe(
        `${URL_IMAGENS_TESTE}/${ANA}/produtos/${burger.id}/id3.webp`,
      );
      expect(chaves()).toEqual(
        [
          `${ANA}/produtos/${burger.id}/id3.webp`,
          `${BETO}/produtos/${pizzaDeBeto.id}/id2.webp`,
        ].sort(),
      );
    });

    it('produto de outra loja: PRODUTO_NAO_ENCONTRADO, sem gravar nada nem tocar no produto', async () => {
      await expect(
        trocar.enviar(ANA, pizzaDeBeto.id, PNG),
      ).rejects.toMatchObject(naoEncontrado);

      expect(chaves()).toEqual([]);
      expect(await fotoDe(BETO, pizzaDeBeto)).toBeNull();
    });

    it('arquivo recusado não muda a foto nem o armazenamento', async () => {
      await trocar.enviar(ANA, burger.id, PNG);

      await expect(
        trocar.enviar(ANA, burger.id, { buffer: Buffer.from('GIF89a') }),
      ).rejects.toMatchObject({ codigo: 'FORMATO_IMAGEM_INVALIDO' });

      const chave = `${ANA}/produtos/${burger.id}/id1.webp`;
      expect(chaves()).toEqual([chave]);
      expect(await fotoDe(ANA, burger)).toBe(chave);
    });
  });

  describe('remover', () => {
    it('apaga o arquivo e deixa o produto sem foto, sem tocar no da outra loja', async () => {
      await trocar.enviar(ANA, burger.id, PNG);
      await trocar.enviar(BETO, pizzaDeBeto.id, PNG);

      await expect(trocar.remover(ANA, burger.id)).resolves.toBeUndefined();

      expect(chaves()).toEqual([`${BETO}/produtos/${pizzaDeBeto.id}/id2.webp`]);
      expect(await fotoDe(ANA, burger)).toBeNull();
    });

    it('produto sem foto: termina sem erro', async () => {
      await expect(trocar.remover(ANA, burger.id)).resolves.toBeUndefined();
      expect(imagens.armazenamento.removidas).toEqual([]);
    });

    it('produto de outra loja: PRODUTO_NAO_ENCONTRADO, sem remover a foto dele', async () => {
      await trocar.enviar(BETO, pizzaDeBeto.id, PNG);

      await expect(trocar.remover(ANA, pizzaDeBeto.id)).rejects.toMatchObject(
        naoEncontrado,
      );

      expect(chaves()).toHaveLength(1);
      expect(await fotoDe(BETO, pizzaDeBeto)).not.toBeNull();
    });
  });
});

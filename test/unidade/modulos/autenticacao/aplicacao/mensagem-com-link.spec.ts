import { mensagemComLink } from '../../../../../src/modulos/autenticacao/aplicacao/mensagem-com-link';
import type { Usuario } from '../../../../../src/modulos/autenticacao/dominio/usuario';

describe('mensagemComLink', () => {
  it('monta saudação, abertura, link e fechamento, cada bloco separado por linha em branco', () => {
    const usuario = { email: 'ana@exemplo.com', nome: 'Ana' } as Usuario;

    const mensagem = mensagemComLink(usuario, {
      assunto: 'Assunto',
      abertura: ['Primeira.', 'Segunda.'],
      link: 'https://exemplo.com/x?token=1',
      fechamento: 'Tchau.',
    });

    expect(mensagem).toEqual({
      para: 'ana@exemplo.com',
      assunto: 'Assunto',
      texto:
        'Olá, Ana.\n\nPrimeira.\nSegunda.\n\nhttps://exemplo.com/x?token=1\n\nTchau.',
    });
  });
});

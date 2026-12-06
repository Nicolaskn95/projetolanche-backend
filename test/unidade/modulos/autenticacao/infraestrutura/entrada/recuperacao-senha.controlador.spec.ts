import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types';

import { respostaErroSchema } from '../../../../../../src/contratos';
import { autenticacaoEmMemoria } from '../../../../../apoio/autenticacao-em-memoria';
import { CONFIGURACAO_TESTE } from '../../../../../apoio/configuracao-teste';
import { subirControladorAutenticacao } from '../../../../../apoio/controlador-autenticacao-teste';
import { RegistroFalso } from '../../../../../apoio/registro.falso';

describe('rotas de recuperação e redefinição de senha (HTTP, com adaptadores em memória)', () => {
  let app: INestApplication<App>;
  let mundo: ReturnType<typeof autenticacaoEmMemoria>;

  beforeEach(async () => {
    mundo = autenticacaoEmMemoria();
    await mundo.cadastrarLojista.executar({
      nome: 'Ana Silva',
      email: 'ana@exemplo.com',
      senha: 'Senha-forte-123',
      nomeLoja: 'Lanche da Ana',
      slug: 'lanche-da-ana',
    });
    app = await subirControladorAutenticacao(
      mundo,
      CONFIGURACAO_TESTE,
      new RegistroFalso(),
    );
  });

  afterEach(async () => {
    await app.close();
  });

  const solicitar = (corpo: object) =>
    request(app.getHttpServer())
      .post('/api/autenticacao/recuperacao-senha')
      .send(corpo);
  const redefinir = (corpo: object) =>
    request(app.getHttpServer())
      .post('/api/autenticacao/redefinicao-senha')
      .send(corpo);

  function esperarErro(
    resposta: request.Response,
    status: number,
    codigo: string,
  ) {
    expect(resposta.status).toBe(status);
    const erro = respostaErroSchema.parse(resposta.body);
    expect(erro.codigo).toBe(codigo);
    return erro;
  }

  describe('POST /api/autenticacao/recuperacao-senha', () => {
    it.each(['ana@exemplo.com', 'ninguem@exemplo.com'])(
      'responde 204 sem corpo para %s',
      async (email) => {
        const resposta = await solicitar({ email });

        expect(resposta.status).toBe(204);
        expect(resposta.text).toBe('');
      },
    );

    it('só põe e-mail na fila para a conta que existe', async () => {
      await solicitar({ email: 'ninguem@exemplo.com' });
      await solicitar({ email: 'ana@exemplo.com' });

      expect(
        mundo.filaEmail.jobs.map(({ dados }) => dados.mensagem.para),
      ).toEqual(['ana@exemplo.com']);
    });

    it('responde VALIDACAO ao e-mail fora do formato, com o campo', async () => {
      const erro = esperarErro(
        await solicitar({ email: 'ana' }),
        400,
        'VALIDACAO',
      );

      expect(erro.detalhes.map((detalhe) => detalhe.campo)).toEqual(['email']);
      expect(mundo.filaEmail.jobs).toEqual([]);
    });
  });

  describe('POST /api/autenticacao/redefinicao-senha', () => {
    beforeEach(() => solicitar({ email: 'ana@exemplo.com' }));

    it('responde 204 sem corpo e sem cookie de sessão', async () => {
      const resposta = await redefinir({
        token: 'token-redefinicao-1',
        novaSenha: 'Senha-nova-456',
      });

      expect(resposta.status).toBe(204);
      expect(resposta.text).toBe('');
      expect(resposta.headers['set-cookie']).toBeUndefined();
    });

    it('responde 422 TOKEN_REDEFINICAO_INVALIDO ao link já usado', async () => {
      const corpo = {
        token: 'token-redefinicao-1',
        novaSenha: 'Senha-nova-456',
      };
      await redefinir(corpo);

      const erro = esperarErro(
        await redefinir(corpo),
        422,
        'TOKEN_REDEFINICAO_INVALIDO',
      );
      expect(erro.detalhes).toEqual([]);
    });

    it('responde VALIDACAO à senha nova curta demais e ao token vazio', async () => {
      const erro = esperarErro(
        await redefinir({ token: '', novaSenha: 'curta' }),
        400,
        'VALIDACAO',
      );

      // Uma senha curta quebra várias regras de força (B77 detalha); aqui basta o campo.
      const campos = new Set(erro.detalhes.map((detalhe) => detalhe.campo));
      expect([...campos].sort()).toEqual(['novaSenha', 'token']);
    });
  });
});

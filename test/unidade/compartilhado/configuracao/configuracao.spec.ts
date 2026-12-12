import { lerConfiguracao } from '../../../../src/compartilhado/configuracao/configuracao';

const ambienteValido = {
  NODE_ENV: 'development',
  PORTA: '3001',
  URL_FRONTEND: 'http://localhost:3000',
  QUANTIDADE_PROXIES_CONFIAVEIS: '0',
  MONGODB_URL: 'mongodb://localhost:27018/projetolanche?replicaSet=rs0',
  REDIS_URL: 'redis://localhost:6379',
  JWT_SEGREDO: 'segredo-de-teste-com-32-caracteres',
  JWT_VALIDADE_SEGUNDOS: '900',
  SESSAO_VALIDADE_DIAS: '30',
  COOKIE_DOMINIO: '',
  COOKIE_SEGURO: 'false',
  SMTP_HOST: 'localhost',
  SMTP_PORTA: '1025',
  SMTP_USUARIO: '',
  SMTP_SENHA: '',
  SMTP_SEGURO: 'false',
  EMAIL_REMETENTE: 'nao-responda@projetolanche.local',
  ARMAZENAMENTO_CHAVE_ACESSO: 'projetolanche',
  ARMAZENAMENTO_CHAVE_SECRETA: 'projetolanche-local',
  ARMAZENAMENTO_BUCKET: 'projetolanche',
  ARMAZENAMENTO_ENDPOINT: 'http://localhost:9000',
  ARMAZENAMENTO_REGIAO: 'auto',
  ARMAZENAMENTO_ESTILO_CAMINHO: 'true',
  ARMAZENAMENTO_URL_PUBLICA: 'http://localhost:9000/projetolanche',
  VIACEP_URL: 'https://viacep.com.br/ws',
  BRASILAPI_URL: 'https://brasilapi.com.br/api/cep/v1',
  OPENCEP_URL: 'https://opencep.com/v1',
  URL_API_PUBLICA: 'http://localhost:3001',
  CRIPTOGRAFIA_CHAVE_CREDENCIAIS: Buffer.alloc(32, 7).toString('base64'),
  MERCADO_PAGO_ID_CLIENTE: 'id-cliente',
  MERCADO_PAGO_SEGREDO_CLIENTE: 'segredo-cliente',
  MERCADO_PAGO_SEGREDO_WEBHOOK: 'segredo-webhook',
  MERCADO_PAGO_URL_API: 'https://api.mercadopago.com',
  MERCADO_PAGO_URL_AUTORIZACAO: 'https://auth.mercadopago.com/authorization',
  PAGBANK_ID_CLIENTE: 'id-pagbank',
  PAGBANK_SEGREDO_CLIENTE: 'segredo-pagbank',
  PAGBANK_TOKEN_PLATAFORMA: 'token-plataforma-pagbank',
  PAGBANK_URL_API: 'https://sandbox.api.pagseguro.com',
  PAGBANK_URL_AUTORIZACAO:
    'https://connect.sandbox.pagbank.com.br/oauth2/authorize',
  MERCADO_PAGO_EMAIL_PAGADOR: 'pagador@projetolanche.local',
  MERCADO_PAGO_ASSINATURA_TOKEN_ACESSO: 'token-assinatura',
  MERCADO_PAGO_ASSINATURA_SEGREDO_WEBHOOK: 'segredo-assinatura',
  EVOLUTION_URL: 'http://localhost:8085',
  EVOLUTION_CHAVE_API: 'chave-local-evolution',
  EVOLUTION_URL_RETORNO: 'http://host.docker.internal:3001',
  ENTREGA_FATOR_CORRECAO_CONTINGENCIA: '1.3',
};

describe('lerConfiguracao', () => {
  it.each([
    'EVOLUTION_URL',
    'EVOLUTION_CHAVE_API',
    'EVOLUTION_URL_RETORNO',
    'MERCADO_PAGO_ASSINATURA_TOKEN_ACESSO',
    'MERCADO_PAGO_ASSINATURA_SEGREDO_WEBHOOK',
  ])(
    'não sobe sem %s e diz qual falta (RNF04, RNF05 (b), seção 9.2)',
    (variavel) => {
      const { [variavel as keyof typeof ambienteValido]: _, ...sem } =
        ambienteValido;
      expect(() => lerConfiguracao(sem)).toThrow(new RegExp(variavel));
      expect(() =>
        lerConfiguracao({ ...ambienteValido, [variavel]: '' }),
      ).toThrow(new RegExp(variavel));
    },
  );

  it('converte as variáveis de ambiente na configuração da aplicação', () => {
    expect(lerConfiguracao(ambienteValido)).toEqual({
      ambiente: 'development',
      porta: 3001,
      urlFrontend: 'http://localhost:3000',
      quantidadeProxiesConfiaveis: 0,
      mongodbUrl: 'mongodb://localhost:27018/projetolanche?replicaSet=rs0',
      redisUrl: 'redis://localhost:6379',
      jwtSegredo: 'segredo-de-teste-com-32-caracteres',
      jwtValidadeSegundos: 900,
      sessaoValidadeDias: 30,
      cookieDominio: null,
      cookieSeguro: false,
      smtp: {
        host: 'localhost',
        porta: 1025,
        seguro: false,
        credenciais: null,
      },
      emailRemetente: 'nao-responda@projetolanche.local',
      armazenamento: {
        endpoint: 'http://localhost:9000',
        regiao: 'auto',
        bucket: 'projetolanche',
        chaveAcesso: 'projetolanche',
        chaveSecreta: 'projetolanche-local',
        estiloCaminho: true,
        urlPublica: 'http://localhost:9000/projetolanche',
      },
      viacepUrl: 'https://viacep.com.br/ws',
      brasilapiUrl: 'https://brasilapi.com.br/api/cep/v1',
      opencepUrl: 'https://opencep.com/v1',
      urlApiPublica: 'http://localhost:3001',
      criptografiaChaveCredenciais: Buffer.alloc(32, 7).toString('base64'),
      mercadoPago: {
        idCliente: 'id-cliente',
        segredoCliente: 'segredo-cliente',
        segredoWebhook: 'segredo-webhook',
        urlApi: 'https://api.mercadopago.com',
        urlAutorizacao: 'https://auth.mercadopago.com/authorization',
        emailPagador: 'pagador@projetolanche.local',
        nomePagador: null,
      },
      pagBank: {
        idCliente: 'id-pagbank',
        segredoCliente: 'segredo-pagbank',
        tokenPlataforma: 'token-plataforma-pagbank',
        urlApi: 'https://sandbox.api.pagseguro.com',
        urlAutorizacao:
          'https://connect.sandbox.pagbank.com.br/oauth2/authorize',
        urlNotificacao: 'http://localhost:3001/api/webhooks/pix/pagbank',
        emailPagador: 'pagador@projetolanche.local',
      },
      mercadoPagoAssinatura: {
        tokenAcesso: 'token-assinatura',
        segredoWebhook: 'segredo-assinatura',
      },
      evolution: {
        url: 'http://localhost:8085',
        chaveApi: 'chave-local-evolution',
        urlRetorno: 'http://host.docker.internal:3001',
      },
      registroErrosDsn: null,
      alertaEmailDestino: null,
      geocodificacao: { url: null, chave: null },
      rotas: { url: null, chave: null },
      entregaFatorCorrecaoContingencia: 1.3,
    });
  });

  it('ALERTA_EMAIL_DESTINO vazio vira null; com valor exige e-mail (RNF13)', () => {
    expect(
      lerConfiguracao({ ...ambienteValido, ALERTA_EMAIL_DESTINO: '' })
        .alertaEmailDestino,
    ).toBeNull();
    expect(
      lerConfiguracao({
        ...ambienteValido,
        ALERTA_EMAIL_DESTINO: 'a@exemplo.test',
      }).alertaEmailDestino,
    ).toBe('a@exemplo.test');
    expect(() =>
      lerConfiguracao({ ...ambienteValido, ALERTA_EMAIL_DESTINO: 'x' }),
    ).toThrow('ALERTA_EMAIL_DESTINO');
  });

  it('REGISTRO_ERROS_DSN vazia ou ausente desliga o serviço de erros; com valor exige URL (RNF13)', () => {
    expect(lerConfiguracao({ ...ambienteValido }).registroErrosDsn).toBeNull();
    expect(
      lerConfiguracao({ ...ambienteValido, REGISTRO_ERROS_DSN: '' })
        .registroErrosDsn,
    ).toBeNull();
    expect(
      lerConfiguracao({
        ...ambienteValido,
        REGISTRO_ERROS_DSN: 'https://chave@erros.exemplo.com/1',
      }).registroErrosDsn,
    ).toBe('https://chave@erros.exemplo.com/1');
    expect(() =>
      lerConfiguracao({ ...ambienteValido, REGISTRO_ERROS_DSN: 'não é url' }),
    ).toThrow('REGISTRO_ERROS_DSN');
  });

  it.each([
    ['curta demais', Buffer.alloc(31, 7).toString('base64')],
    ['longa demais', Buffer.alloc(33, 7).toString('base64')],
    ['fora de base64', 'isto não é base64!'],
    ['vazia', ''],
  ])(
    'recusa a subida com a chave das credenciais %s (RNF08)',
    (_caso, chave) => {
      expect(() =>
        lerConfiguracao({
          ...ambienteValido,
          CRIPTOGRAFIA_CHAVE_CREDENCIAIS: chave,
        }),
      ).toThrow('CRIPTOGRAFIA_CHAVE_CREDENCIAIS');
    },
  );

  it.each([
    'URL_API_PUBLICA',
    'MERCADO_PAGO_URL_API',
    'MERCADO_PAGO_URL_AUTORIZACAO',
    'PAGBANK_URL_API',
    'PAGBANK_URL_AUTORIZACAO',
    'EVOLUTION_URL',
    'EVOLUTION_URL_RETORNO',
  ])('recusa %s terminada em barra', (variavel) => {
    expect(() =>
      lerConfiguracao({ ...ambienteValido, [variavel]: 'http://x.teste/' }),
    ).toThrow(variavel);
  });

  it.each([
    'MERCADO_PAGO_ID_CLIENTE',
    'MERCADO_PAGO_SEGREDO_CLIENTE',
    'MERCADO_PAGO_SEGREDO_WEBHOOK',
    'PAGBANK_ID_CLIENTE',
    'PAGBANK_SEGREDO_CLIENTE',
    'PAGBANK_TOKEN_PLATAFORMA',
  ])('recusa %s vazia', (variavel) => {
    expect(() =>
      lerConfiguracao({ ...ambienteValido, [variavel]: '' }),
    ).toThrow(variavel);
  });

  it('lê MERCADO_PAGO_NOME_PAGADOR e trata vazio como não enviar', () => {
    expect(
      lerConfiguracao({ ...ambienteValido, MERCADO_PAGO_NOME_PAGADOR: 'APRO' })
        .mercadoPago.nomePagador,
    ).toBe('APRO');
    expect(
      lerConfiguracao({ ...ambienteValido, MERCADO_PAGO_NOME_PAGADOR: '' })
        .mercadoPago.nomePagador,
    ).toBeNull();
  });

  it('recusa MERCADO_PAGO_EMAIL_PAGADOR que não é e-mail', () => {
    expect(() =>
      lerConfiguracao({
        ...ambienteValido,
        MERCADO_PAGO_EMAIL_PAGADOR: 'nao-e-email',
      }),
    ).toThrow('MERCADO_PAGO_EMAIL_PAGADOR');
  });

  it('lê o estilo de endereço do R2 (sem estilo caminho)', () => {
    const { armazenamento } = lerConfiguracao({
      ...ambienteValido,
      ARMAZENAMENTO_ESTILO_CAMINHO: 'false',
    });

    expect(armazenamento.estiloCaminho).toBe(false);
  });

  it.each([
    'ARMAZENAMENTO_CHAVE_ACESSO',
    'ARMAZENAMENTO_CHAVE_SECRETA',
    'ARMAZENAMENTO_BUCKET',
    'ARMAZENAMENTO_REGIAO',
  ])('recusa %s vazia', (variavel) => {
    expect(() =>
      lerConfiguracao({ ...ambienteValido, [variavel]: '' }),
    ).toThrow(variavel);
  });

  it.each(['ARMAZENAMENTO_ENDPOINT', 'ARMAZENAMENTO_URL_PUBLICA'])(
    'recusa %s que não é endereço http',
    (variavel) => {
      expect(() =>
        lerConfiguracao({ ...ambienteValido, [variavel]: 'ftp://servidor' }),
      ).toThrow(variavel);
    },
  );

  it('recusa ARMAZENAMENTO_URL_PUBLICA terminada em barra, que geraria // nas URLs', () => {
    expect(() =>
      lerConfiguracao({
        ...ambienteValido,
        ARMAZENAMENTO_URL_PUBLICA: 'http://localhost:9000/projetolanche/',
      }),
    ).toThrow('ARMAZENAMENTO_URL_PUBLICA');
  });

  it('recusa VIACEP_URL terminada em barra, que geraria // na consulta (seção 9.2)', () => {
    expect(() =>
      lerConfiguracao({
        ...ambienteValido,
        VIACEP_URL: 'https://viacep.com.br/ws/',
      }),
    ).toThrow('VIACEP_URL');
  });

  it('lê as credenciais do SMTP e a conexão TLS quando informadas', () => {
    const { smtp } = lerConfiguracao({
      ...ambienteValido,
      SMTP_USUARIO: 'remetente',
      SMTP_SENHA: 'senha-smtp',
      SMTP_SEGURO: 'true',
    });

    expect(smtp.seguro).toBe(true);
    expect(smtp.credenciais).toEqual({
      usuario: 'remetente',
      senha: 'senha-smtp',
    });
  });

  it('trata SMTP_USUARIO e SMTP_SENHA ausentes como SMTP sem autenticação', () => {
    const {
      SMTP_USUARIO: _usuario,
      SMTP_SENHA: _senha,
      ...semCredenciais
    } = ambienteValido;

    expect(lerConfiguracao(semCredenciais).smtp.credenciais).toBeNull();
  });

  it.each([
    ['SMTP_USUARIO', 'remetente'],
    ['SMTP_SENHA', 'senha-smtp'],
  ])(
    'recusa %s informado sem o outro dado da credencial',
    (variavel, valor) => {
      expect(() =>
        lerConfiguracao({ ...ambienteValido, [variavel]: valor }),
      ).toThrow(/SMTP_USUARIO e SMTP_SENHA/);
    },
  );

  it('lê o domínio do cookie e o cookie seguro quando informados', () => {
    const configuracao = lerConfiguracao({
      ...ambienteValido,
      COOKIE_DOMINIO: 'seusaas.com',
      COOKIE_SEGURO: 'true',
    });

    expect(configuracao.cookieDominio).toBe('seusaas.com');
    expect(configuracao.cookieSeguro).toBe(true);
  });

  it('trata COOKIE_DOMINIO ausente como sem domínio', () => {
    const { COOKIE_DOMINIO: _ausente, ...semDominio } = ambienteValido;

    expect(lerConfiguracao(semDominio).cookieDominio).toBeNull();
  });

  it('recusa a subida dizendo qual variável obrigatória falta', () => {
    const { MONGODB_URL: _ausente, ...semMongo } = ambienteValido;

    expect(() => lerConfiguracao(semMongo)).toThrow(/MONGODB_URL/);
  });

  it('recusa a subida sem QUANTIDADE_PROXIES_CONFIAVEIS, que não tem padrão (seção 5.2)', () => {
    const { QUANTIDADE_PROXIES_CONFIAVEIS: _ausente, ...semProxies } =
      ambienteValido;
    expect(() => lerConfiguracao(semProxies)).toThrow(
      /QUANTIDADE_PROXIES_CONFIAVEIS/,
    );
  });

  it('lista todas as variáveis com problema de uma vez', () => {
    expect(() =>
      lerConfiguracao({ ...ambienteValido, PORTA: 'tres mil', REDIS_URL: '' }),
    ).toThrow(/PORTA[\s\S]*REDIS_URL/);
  });

  it.each([
    ['NODE_ENV', 'homologacao'],
    ['PORTA', '0'],
    ['PORTA', '65536'],
    ['PORTA', '3001.5'],
    ['URL_FRONTEND', 'localhost:3000'],
    ['QUANTIDADE_PROXIES_CONFIAVEIS', ''],
    ['QUANTIDADE_PROXIES_CONFIAVEIS', '-1'],
    ['QUANTIDADE_PROXIES_CONFIAVEIS', '1.5'],
    ['QUANTIDADE_PROXIES_CONFIAVEIS', 'true'],
    ['MONGODB_URL', 'http://localhost:27018'],
    ['REDIS_URL', 'mongodb://localhost:6379'],
    ['JWT_SEGREDO', 'curto-demais'],
    ['JWT_VALIDADE_SEGUNDOS', '0'],
    ['JWT_VALIDADE_SEGUNDOS', 'quinze'],
    ['SESSAO_VALIDADE_DIAS', '0'],
    ['SESSAO_VALIDADE_DIAS', '1.5'],
    ['COOKIE_SEGURO', 'sim'],
    ['SMTP_HOST', ''],
    ['SMTP_PORTA', '0'],
    ['SMTP_PORTA', '65536'],
    ['SMTP_SEGURO', 'sim'],
    ['EMAIL_REMETENTE', 'sem-arroba'],
    ['VIACEP_URL', ''],
    ['VIACEP_URL', 'viacep.com.br/ws'],
    ['BRASILAPI_URL', ''],
    ['BRASILAPI_URL', 'https://brasilapi.com.br/api/cep/v1/'],
    ['OPENCEP_URL', ''],
    ['OPENCEP_URL', 'opencep.com/v1'],
  ])('recusa %s com o valor %p', (variavel, valor) => {
    expect(() =>
      lerConfiguracao({ ...ambienteValido, [variavel]: valor }),
    ).toThrow(new RegExp(variavel));
  });

  it.each([
    ['PORTA', '1'],
    ['PORTA', '65535'],
    ['QUANTIDADE_PROXIES_CONFIAVEIS', '2'],
    [
      'MONGODB_URL',
      'mongodb+srv://usuario:senha@cluster.exemplo.net/projetolanche',
    ],
    ['REDIS_URL', 'rediss://usuario:senha@redis.exemplo.net:6380/2'],
    ['JWT_SEGREDO', '0123456789abcdef'],
    ['JWT_VALIDADE_SEGUNDOS', '1'],
    ['SESSAO_VALIDADE_DIAS', '1'],
    ['SMTP_PORTA', '65535'],
  ])('aceita %s com o valor %p', (variavel, valor) => {
    expect(() =>
      lerConfiguracao({ ...ambienteValido, [variavel]: valor }),
    ).not.toThrow();
  });

  describe('mapas da taxa por raio (seção 9.9)', () => {
    it('serviços de mapas são opcionais: vazios viram null', () => {
      const config = lerConfiguracao({
        ...ambienteValido,
        GEOCODIFICACAO_URL: '',
        GEOCODIFICACAO_CHAVE: '',
      });
      expect(config.geocodificacao).toEqual({ url: null, chave: null });
      expect(config.rotas).toEqual({ url: null, chave: null });
    });

    it('lê URL e chave de cada serviço', () => {
      const config = lerConfiguracao({
        ...ambienteValido,
        GEOCODIFICACAO_URL: 'https://geo.exemplo.test/v1',
        GEOCODIFICACAO_CHAVE: 'chave-geo',
        ROTAS_URL: 'https://rotas.exemplo.test',
        ROTAS_CHAVE: 'chave-rotas',
      });
      expect(config.geocodificacao).toEqual({
        url: 'https://geo.exemplo.test/v1',
        chave: 'chave-geo',
      });
      expect(config.rotas).toEqual({
        url: 'https://rotas.exemplo.test',
        chave: 'chave-rotas',
      });
    });

    it.each(['GEOCODIFICACAO_URL', 'ROTAS_URL'])(
      'recusa %s terminada em barra',
      (variavel) => {
        expect(() =>
          lerConfiguracao({ ...ambienteValido, [variavel]: 'https://a.test/' }),
        ).toThrow(variavel);
      },
    );

    it('o fator de correção é obrigatório', () => {
      const { ENTREGA_FATOR_CORRECAO_CONTINGENCIA: _, ...sem } = ambienteValido;
      expect(() => lerConfiguracao(sem)).toThrow(
        'ENTREGA_FATOR_CORRECAO_CONTINGENCIA',
      );
    });

    it.each([
      ['1', 1],
      ['1.25', 1.25],
      ['2', 2],
    ])('aceita o fator %s', (texto, numero) => {
      expect(
        lerConfiguracao({
          ...ambienteValido,
          ENTREGA_FATOR_CORRECAO_CONTINGENCIA: texto,
        }).entregaFatorCorrecaoContingencia,
      ).toBe(numero);
    });

    it.each(['0.99', '0', '-1', '1,3', 'abc', ''])(
      'recusa o fator %p (menor que 1 ou fora do formato)',
      (texto) => {
        expect(() =>
          lerConfiguracao({
            ...ambienteValido,
            ENTREGA_FATOR_CORRECAO_CONTINGENCIA: texto,
          }),
        ).toThrow('ENTREGA_FATOR_CORRECAO_CONTINGENCIA');
      },
    );
  });

  describe('produção (RNF08)', () => {
    const producao = {
      ...ambienteValido,
      NODE_ENV: 'production',
      COOKIE_SEGURO: 'true',
      URL_FRONTEND: 'https://exemplo.com.br',
      URL_API_PUBLICA: 'https://api.exemplo.com.br',
      ALERTA_EMAIL_DESTINO: 'alertas@exemplo.test',
    };

    it('sobe com HTTPS e cookie seguro', () => {
      expect(() => lerConfiguracao(producao)).not.toThrow();
    });

    it.each([
      ['COOKIE_SEGURO', 'false'],
      ['URL_FRONTEND', 'http://exemplo.com.br'],
      ['URL_API_PUBLICA', 'http://api.exemplo.com.br'],
      ['ALERTA_EMAIL_DESTINO', ''],
    ])('recusa a subida com %s=%s e diz a variável', (variavel, valor) => {
      expect(() => lerConfiguracao({ ...producao, [variavel]: valor })).toThrow(
        new RegExp(variavel),
      );
    });
  });
});

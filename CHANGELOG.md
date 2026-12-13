# Changelog

Todas as mudanças relevantes da API ficam registradas aqui.

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o projeto usa [versionamento semântico](https://semver.org/lang/pt-BR/). Cada etapa do MVP concluída vira uma versão `0.N.0`; correção depois da etapa vira `0.N.1`, `0.N.2`…; a `1.0.0` fica para o fim do MVP (etapa 7). A política está em `contratos/decisoes/versionamento.md`, no repositório raiz.

## [Não lançado]

## [1.0.0-rc.7] - 2026-12-13

Sétima candidata à 1.0.0, só para teste: distância pela rota mais curta, endereço conferido com mais rigor e checkout sem a localização do aparelho.

### Adicionado

- `whatsappConectado` na loja pública: o checkout só avisa das mensagens quando a loja está com o WhatsApp conectado (RNF09).

### Removido

- Rota `endereco-por-localizacao`: o cliente informa o CEP, e o serviço de mapas não é mais consultado pela posição do aparelho (RF16).

### Corrigido

- Endereço só é tratado como exato no mapa com a rua e o número conferidos: rua inexistente ou endereço sem número passavam como exatos (RF16).
- A distância da entrega por raio passa a ser a da rota mais curta, não a da mais rápida, que podia dar voltas e cobrar uma faixa acima (RF11).

## [1.0.0-rc.6] - 2026-12-12

Sexta candidata à 1.0.0: taxa de entrega por raio e envio do WhatsApp com menos risco de banimento.

### Adicionado

- Taxa de entrega por raio: modo por bairro ou por raio, faixas de distância e Ponto da loja. A distância é a da rota pelas ruas; com o serviço de mapas fora do ar, linha reta vezes o fator de correção (RF05, RF11, RF16, RF20).
- O pedido guarda o cálculo da entrega e só é criado se a taxa e o modo ainda são os que o cliente viu.
- Link do mapa na mensagem ao motoboy, no modo raio (RF28).
- Adaptadores do Geoapify para endereços e rotas, com cache curto.
- Variáveis `ENTREGA_FATOR_CORRECAO_CONTINGENCIA` (obrigatória), `GEOCODIFICACAO_URL`, `GEOCODIFICACAO_CHAVE`, `ROTAS_URL` e `ROTAS_CHAVE`.

### Alterado

- Mensagens do WhatsApp com ritmo por loja, para reduzir o risco de banimento do número: de 3 a 8 s, sorteados, entre dois textos da mesma loja, com "digitando" de 1 a 3 s antes de cada um. Uma loja não espera pela outra (RNF04).
- Número que a Evolution API diz não ter WhatsApp não é consultado de novo por 24 horas.

### Corrigido

- Envio do WhatsApp sem resposta da Evolution API (tempo esgotado) não é mais repetido: o cliente podia receber a mesma mensagem várias vezes.

## [1.0.0-rc.5] - 2026-12-12

Quinta candidata à 1.0.0: PagBank como segundo provedor de PIX (RF29), escolhido pelo Super Admin.

### Adicionado

- Adaptador do PagBank (Connect/OAuth, criação do pedido PIX com QR Code, consulta, expiração e estorno), ao lado do Mercado Pago; um provedor ativo por vez na plataforma.
- CPF do pagador no pedido PIX quando o provedor ativo é o PagBank (`pixExigeCpf` na loja pública, `pagamento.cpf`, erro `CPF_PAGADOR_OBRIGATORIO`); o CPF só é repassado ao PagBank e não fica gravado nem em log.
- Nome do cliente do checkout enviado ao PagBank em `customer.name`.
- Webhook do PagBank em `POST /api/webhooks/pix/pagbank`, validado por reconsulta do pedido na API do PagBank com o token da loja.
- Variáveis obrigatórias `PAGBANK_ID_CLIENTE`, `PAGBANK_SEGREDO_CLIENTE`, `PAGBANK_URL_API`, `PAGBANK_URL_AUTORIZACAO` e `PAGBANK_TOKEN_PLATAFORMA`.

### Alterado

- Cobrança e renovação usam o provedor da conexão da loja; consulta, expiração e estorno usam o provedor do pagamento. O Mercado Pago funciona como antes.
- Notificação de PIX recebe o corpo bruto da requisição.

## [1.0.0-rc.4] - 2026-12-10

Quarta candidata à 1.0.0, junto com o front (pedidos do dono de 07/12 a 10/12, só no painel). Sem mudança de API.

### Alterado

- CI: `BRASILAPI_URL` e `OPENCEP_URL` nos testes de integração.
- Workflow de implantação renomeado para `CD` (`cd.yml`).

## [1.0.0-rc.3] - 2026-12-07

Terceira candidata à 1.0.0: pedidos do dono de 06/12 e as lacunas fechadas no levantamento (RF37, RF38, RF39, RF28 ampliado).

### Adicionado

- Prazo de aceite da loja, de 5 a 60 minutos (RF37): `PUT /api/painel/loja/prazo-aceite`; o pedido guarda o prazo com que entrou e a origem do cancelamento.
- Cancelamento automático do pedido não respondido no prazo (RF37): fila `cancelamento-automatico` com um job por pedido e varredura a cada minuto; evento `pedido:cancelado_automaticamente` no painel.
- `GET /api/painel/pedidos/cancelados-automaticamente`, só os de hoje (RF38).
- Faixas amarela e vermelha da coluna Novo em % do prazo de aceite: `PUT /api/painel/loja/faixas-aceite`.
- Troca de senha pelo perfil, que derruba as outras sessões na hora (RF39); o token de acesso passa a levar a sessão (`sid`).
- Consulta de CEP no painel (`GET /api/painel/loja/cep/:cep`), com ViaCEP, BrasilAPI e OpenCEP em sequência e cache do resultado.
- Aviso ao motoboy quando um pedido em `saiu_para_entrega` é cancelado.

### Alterado

- Toda senha nova exige 8 caracteres ou mais, com maiúscula, minúscula e número.
- Número do endereço aceita só dígitos ou `S/N` (loja e checkout).

### Implantação

- Acrescentar `BRASILAPI_URL` e `OPENCEP_URL` ao `api.env`. Tokens emitidos antes desta versão (sem `sid`) deixam de valer: todos entram de novo uma vez.

## [1.0.0-rc.2] - 2026-12-05

Segunda candidata à 1.0.0: acrescenta a personalização do cardápio pedida pelo dono depois da rc.1 (RF35, RF36). Publica as imagens para a implantação de produção.

### Adicionado

- `padraoFundo` da loja (RF35) e rota `PUT /api/painel/loja/padrao-fundo`.
- `estiloCabecalho` e foto de capa da loja (RF36): rotas `PUT /api/painel/loja/estilo-cabecalho`, `PUT` e `DELETE /api/painel/loja/capa`; capa reprocessada até 1600 px e protegida da limpeza de imagens órfãs.

## [1.0.0-rc.1] - 2026-12-01

Candidata à 1.0.0 (etapa 7: LGPD, observabilidade e implantação). Publica as imagens para a implantação de produção; vira `1.0.0` depois das conferências de produção.

### Adicionado

- Logs em linhas JSON, com o erro inesperado levado a um ponto único e sem dado pessoal (RNF13, RNF09).
- Erros inesperados enviados ao GlitchTip, sem dado pessoal (RNF13, RNF09).
- Alerta por e-mail de fila acumulada, job esgotado e recusas repetidas de webhook, no máximo um por problema a cada 30 min (RNF13).
- Exclusão dos dados do cliente pelo lojista, numa transação, recusada com pedido em andamento (RNF09).
- `npm run limpar-imagens-orfas`, que lista e remove as imagens sem referência com mais de 24 h (RNF17).
- Imagem Docker do back-end, publicada no GitHub Container Registry na tag `v*` (RNF12).
- Encerramento limpo por SIGTERM: os consumidores esperam o job em andamento por até 30 s e o processo sai com código 0 (RNF12).
- Backup diário do MongoDB com 7 dias de retenção, e a exclusão de clientes reaplicada depois de uma restauração (RNF12, RNF09).
- Redis da API atrás de TLS no servidor de apoio (B64).
- Script de carga do RNF11 (a medição é feita na implantação).
- Licença: todos os direitos reservados.

### Alterado

- Em produção, a subida é recusada sem HTTPS, com cookie sem Secure ou sem o destino dos alertas, e a recusa sai em JSON (RNF08, RNF13).

### Corrigido

- Testes instáveis sob carga: e-mail da conta criada pelo Super Admin e log do estorno PIX depois da desconexão.

## [0.6.0] - 2026-11-29

Etapa 6: Super Admin, planos e assinaturas.

### Adicionado

- Comando para criar o primeiro Super Admin (RF14).
- Planos do Super Admin e assinatura da loja com teste grátis (RF15, RF31, RF32).
- Assinatura de plano com cobrança recorrente no Mercado Pago e webhook da assinatura (RF32).
- Lista de lojas, criação de conta de lojista, bloqueio e desbloqueio de loja pelo Super Admin (RF14).
- Falta de pagamento com tolerância, bloqueio e reativação da loja; painel da loja bloqueada só para leitura (RF33).
- Métricas da plataforma para o Super Admin (RF34).
- PIX definido pelo Super Admin.

### Corrigido

- Teste instável de criar conta de lojista.
- Reavaliação da assinatura no bloqueio e desbloqueio de loja, que tinha se perdido.

### Pendente do dono

- Conferências que exigem criar pedido, feitas quando o dono fornecer números de celular para teste: checkout recusado em loja bloqueada, loja inadimplente recebendo pedidos, pedido PIX já criado com o PIX desligado e Dinheiro e Cartão na Entrega no checkout.
- Cobrança real da assinatura no Mercado Pago, com as credenciais do dono (conferida com o servidor simulado).

## [0.5.0] - 2026-11-28

Etapa 5: cupons, clientes e faturamento.

### Adicionado

- Cupons de valor fixo e percentual no painel (RF27).
- Validação do cupom no checkout e aplicação no pedido, com reserva e devolução do uso (RF18).
- Lista de clientes e histórico de pedidos de cada cliente no painel (RF13).
- Faturamento do mês no painel (RF13).

## [0.4.0] - 2026-11-28

Etapa 4: WhatsApp e motoboys.

### Adicionado

- Conexão do WhatsApp da loja pela Evolution API: situação, QR Code, webhook, fila de conexões e aviso de queda em tempo real (RF30).
- Mensagens de status do pedido ao cliente pelo WhatsApp, por fila (RF07).
- Cadastro e edição de entregadores, despacho do pedido com mensagem ao motoboy e contagem de entregas por período (RF28).

## [0.3.0] - 2026-11-22

Etapa 3: PIX.

### Adicionado

- Conexão OAuth da loja com o provedor PIX (Mercado Pago, API de Orders), com credenciais cifradas (RF29).
- Pedido com PIX: QR Code e copia e cola com validade de 30 minutos (RF06).
- Confirmação automática do pagamento pelo webhook do provedor, com assinatura conferida (RF10, RNF08).
- Expiração do PIX com cancelamento do pedido e estorno ao recusar ou cancelar pedido pago (RF19, RF26).
- Estorno do PIX tardio ou com outro valor e lista dos estornos do dia no painel (RF26).
- Desconexão do provedor PIX.

## [0.2.0] - 2026-11-21

Etapa 2: pedido sem PIX.

### Adicionado

- Pausa da loja e regras de pedido no painel (RF24, RF25).
- Zonas de entrega, bairros atendidos e consulta de CEP (RF11, RF16).
- Criação do pedido pela rota pública, com dinheiro ou cartão na entrega (RF03 a RF05).
- Acompanhamento e cancelamento do pedido pelo cliente (RF17, RF19).
- Kanban de pedidos no painel: avanço, recusa e cancelamento (RF09).
- Tempo real dos pedidos pelo Socket.io (RF09, RF17, RNF02).

## [0.1.0] - 2026-11-15

Etapa 1: loja e cardápio.

### Adicionado

- Cadastro, login, renovação e saída da sessão do lojista (RF21).
- Recuperação e redefinição de senha por e-mail (RF22).
- Limite de requisições por IP nas rotas públicas de autenticação (RNF08).
- Dados, horários de funcionamento, cor principal e logo da loja (RF12, RF23).
- Cardápio do painel: categorias, grupos de opções, produtos e foto do produto (RF08, RNF17).
- Cardápio público pelo slug da loja (RF01, RF02).

## [0.0.0] - 2026-11-14

Etapa 0: fundação.

### Adicionado

- Projeto Nest.js 11 com TypeScript estrito, Jest e ambiente local (MongoDB, Redis, MinIO).
- Base compartilhada: configuração, erros, rotas, tempo, banco e filas.
- Rota `GET /api/saude`.

[Não lançado]: v1.0.0-rc.2...HEAD
[1.0.0-rc.2]: v1.0.0-rc.1...v1.0.0-rc.2
[1.0.0-rc.1]: v0.6.0...v1.0.0-rc.1
[0.6.0]: v0.5.0...v0.6.0
[0.5.0]: v0.4.0...v0.5.0
[0.4.0]: v0.3.0...v0.4.0
[0.3.0]: v0.2.0...v0.3.0
[0.2.0]: v0.1.0...v0.2.0
[0.1.0]: v0.0.0...v0.1.0
[0.0.0]: v0.0.0

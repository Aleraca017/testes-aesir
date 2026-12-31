export const GERAL_PAGE_TOURS = {
  "/": {
    fallback: {
      title: "Acesso ao AESIR",
      description:
        "Informe seu e-mail corporativo e senha no formulário de login para entrar na plataforma.",
    },
    steps: [
      {
        element: '[data-tour="login-identidade"]',
        title: "O que é o AESIR",
        description:
          "Advanced Evaluation System Intelligence Response: cada letra representa um pilar do sistema.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="login-modulos"]',
        title: "Serviços do AESIR",
        description:
          "Visão rápida do que a plataforma corporativa da Odeen oferece.",
        side: "right",
        align: "center",
      },
      {
        element: '[data-tour="login-formulario"]',
        title: "Credenciais de acesso",
        description:
          "Digite seu e-mail corporativo e senha. Use o ícone do olho para conferir a digitação se precisar.",
        side: "left",
        align: "center",
      },
      {
        element: '[data-tour="login-recuperar"]',
        title: "Recuperar senha",
        description:
          "Informe seu e-mail corporativo para receber o link de criação de uma nova senha.",
        side: "left",
        align: "center",
      },
      {
        element: '[data-tour="login-entrar"]',
        title: "Entrar na plataforma",
        description:
          "Clique aqui para entrar. Permita a localização quando o navegador pedir: sem ela o acesso não é liberado.",
        side: "top",
        align: "center",
      },
      {
        element: '[data-tour="login-acoes-topo"]',
        title: "Tema e guia rápido",
        description:
          "Alterne entre tema claro e escuro ou reabra este guia sempre que precisar.",
        side: "left",
        align: "start",
      },
    ],
  },

  "/public/telecom/relatorios/preencher": {
    fallback: {
      title: "Preenchimento de Relatório",
      description:
        "Complete as fases com os dados e fotos do site e clique em Enviar Relatório na última etapa.",
    },
    steps: [
      {
        element: '[data-tour="preencher-relatorio-cabecalho"]',
        title: "Dados do atendimento",
        description:
          "Confira o site, o tipo de serviço e o código MSAN do relatório aberto. Aqui também ficam o tema e este guia.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="preencher-relatorio-gps"]',
        title: "Localização GPS",
        description:
          "Libere o GPS no celular para gravar automaticamente endereço, coordenadas e data nas fotos de campo.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="preencher-relatorio-fases"]',
        title: "Etapas do relatório",
        description:
          "Acompanhe o progresso entre as fases e toque nas concluídas para revisar respostas anteriores.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="preencher-relatorio-campos"]',
        title: "Campos da fase atual",
        description:
          "Responda aos itens obrigatórios e anexe fotos ou vídeos solicitados. Seu rascunho é salvo automaticamente.",
        side: "top",
        align: "center",
      },
      {
        element: '[data-tour="preencher-relatorio-navegacao"]',
        title: "Avançar e enviar",
        description:
          "Use estes botões para voltar, avançar após validação da etapa ou finalizar o envio na última fase.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/home": {
    fallback: {
      title: "Página inicial",
      description:
        "Conheça o AESIR, leia a lousa da equipe e use o menu lateral para acessar as páginas liberadas.",
    },
    steps: [
      {
        element: '[data-tour="home-cabecalho"]',
        title: "O que é o AESIR",
        description:
          "Ponto inicial do sistema, com o resumo do que a plataforma faz.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="home-lousa"]',
        title: "Lousa da equipe",
        description:
          "Mural com as frases aprovadas mais recentes, assinadas com o nome e a lotação de quem escreveu.",
        side: "top",
        align: "center",
      },
      {
        element: '[data-tour="home-lousa-escrever"]',
        title: "Escrever na lousa",
        description:
          "Deixe sua frase. Ela passa por aprovação antes de aparecer para todos.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="home-lousa-aprovar"]',
        title: "Aprovar frases",
        description:
          "Veja a fila de frases pendentes e aprove ou recuse cada uma. Para tirar da lousa uma frase já publicada, use o botão Retirar nela.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="home-modulos"]',
        title: "Módulos do sistema",
        description:
          "Conheça os quatro pilares integrados: Telecomunicações, Sindicâncias, Investigações e Operação.",
        side: "top",
        align: "center",
      },
      {
        element: '[data-tour="home-modulo-card"]',
        title: "Cartão do módulo",
        description:
          "Cada cartão identifica o módulo pela cor e lista o que ele faz. Use o menu lateral para abrir as telas liberadas.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="home-recursos"]',
        title: "Outros recursos",
        description:
          "Atendimento, webmonitoramento, financeiro, recrutamento, ferramentas e gestão também fazem parte do sistema.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/conta": {
    fallback: {
      title: "Minha Conta",
      description:
        "Gerencie sua foto de perfil, confira seus dados cadastrais e atualize sua senha de acesso.",
    },
    steps: [
      {
        element: '[data-tour="conta-cabecalho"]',
        title: "Minha conta",
        description:
          "Veja o status da sua sessão autenticada e acesse suas configurações pessoais.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="conta-avatar"]',
        title: "Foto de perfil",
        description:
          "Envie, recorte ou remova sua foto de avatar exibida na barra lateral do sistema.",
        side: "right",
        align: "start",
      },
      {
        element: '[data-tour="conta-dados"]',
        title: "Dados corporativos",
        description:
          "Confira nome, e-mail, cargo, UEN e grupo de acesso vinculados ao seu perfil pela administração.",
        side: "right",
        align: "start",
      },
      {
        element: '[data-tour="conta-senha"]',
        title: "Alterar senha",
        description:
          "Informe a senha atual, crie uma nova seguindo o checklist e permita a localização quando o navegador pedir. Sessões antigas serão encerradas após a troca.",
        side: "left",
        align: "start",
      },
    ],
  },

  "/sobre": {
    fallback: {
      title: "Sobre o Sistema",
      description:
        "Confira a versão atual do AESIR e o histórico de atualizações liberadas para você.",
    },
    steps: [
      {
        element: '[data-tour="sobre-cabecalho"]',
        title: "Sobre o sistema",
        description:
          "Consulte informações da plataforma e acompanhe a evolução das entregas do AESIR.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="sobre-versao"]',
        title: "Versão atual",
        description:
          "Veja o número da versão publicada no momento e a data da última atualização aplicada.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="sobre-atualizacoes"]',
        title: "Histórico de atualizações",
        description:
          "Acompanhe adições, alterações e remoções liberadas para os seus grupos de acesso.",
        side: "top",
        align: "start",
      },
    ],
  },

  "/time": {
    fallback: {
      title: "Organograma do Time",
      description:
        "Explore a estrutura hierárquica do seu time, busque colaboradores e consulte detalhes de cada integrante.",
    },
    steps: [
      {
        element: '[data-tour="time-cabecalho"]',
        title: "Organograma do time",
        description:
          "Visualize a estrutura hierárquica e operacional das equipes em que você participa.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="time-acoes"]',
        title: "Controles do topo",
        description:
          "Ative o modo ShowTime nos cartões, atualize o fluxograma ou acesse a organização de times.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="time-abas"]',
        title: "Seleção de equipe",
        description:
          "Alterne entre os organogramas liberados e confira o total de colaboradores em cada time.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="time-busca"]',
        title: "Localizar colaborador",
        description:
          "Pesquise por nome, cargo ou UEN para centralizar rapidamente o integrante no fluxograma.",
        side: "left",
        align: "start",
      },
      {
        element: [
          '[data-tour="time-fluxograma"]',
          '[data-tour="time-fluxograma-vazio"]',
          '[data-tour="time-vazio"]',
        ],
        title: "Fluxograma interativo",
        description:
          "Arraste e dê zoom no diagrama. Clique para destacar a cadeia de comando ou dê duplo clique para abrir detalhes.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/planner": {
    fallback: {
      title: "Planner de Demandas",
      description:
        "Acompanhe solicitações de melhorias e correções no quadro Kanban ou nas abas por etapa.",
    },
    steps: [
      {
        element: '[data-tour="planner-cabecalho"]',
        title: "Planner de demandas",
        description:
          "Acompanhe sugestões, melhorias e correções do sistema desde a abertura até a entrega.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="planner-acoes"]',
        title: "Atualizar e solicitar",
        description:
          "Sincronize as demandas ou clique em Nova Demanda para registrar uma solicitação.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="planner-indicadores"]',
        title: "Resumo por etapa",
        description:
          "Veja a contagem em cada fase do fluxo e clique em um cartão para focar nessa etapa.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="planner-filtros"]',
        title: "Abas e filtros",
        description:
          "Alterne entre o Kanban completo e abas focadas, ou filtre por texto, diretoria, UEN, módulo e prioridade.",
        side: "bottom",
        align: "center",
      },
      {
        element: ['[data-tour="planner-quadro"]', '[data-tour="planner-lista"]'],
        title: "Quadro de demandas",
        description:
          "Clique em um cartão para abrir detalhes e histórico, ou arraste entre colunas quando tiver permissão.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/dev/changelogs": {
    fallback: {
      title: "Changelogs do Sistema",
      description:
        "Gerencie releases, filtre comunicados por tipo e publique novas versões para os grupos de acesso.",
    },
    steps: [
      {
        element: '[data-tour="changelogs-cabecalho"]',
        title: "Gestão de changelogs",
        description:
          "Controle o histórico de versões, migrações e comunicados técnicos publicados no sistema.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="changelogs-acoes"]',
        title: "Publicar nova versão",
        description:
          "Recarregue a lista ou clique em Novo Changelog para cadastrar uma nova release.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="changelogs-filtros"]',
        title: "Busca e filtros",
        description:
          "Pesquise por versão, título ou autor, filtre por categoria de comunicado e veja a última versão ativa.",
        side: "bottom",
        align: "center",
      },
      {
        element: [
          '[data-tour="changelogs-tabela"]',
          '[data-tour="changelogs-vazio"]',
        ],
        title: "Histórico de releases",
        description:
          "Consulte público-alvo, visualizações e alterações de cada versão, além das ações de detalhe, edição e exclusão.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/ferramentas/calculadora-pr": {
    fallback: {
      title: "Calculadora de Pronta Resposta",
      description:
        "Selecione o tipo de acionamento, informe o período e a quilometragem para apurar o valor total.",
    },
    steps: [
      {
        element: '[data-tour="calculadora-pr-cabecalho"]',
        title: "Calculadora PR",
        description:
          "Simule valores de acionamentos com base na tabela vigente. Clique em Atualizar para recarregar tarifas.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="calculadora-pr-tipo"]',
        title: "Tipo de acionamento",
        description:
          "Escolha a modalidade para carregar automaticamente valor fixo, franquias e tarifas de hora e km extras.",
        side: "right",
        align: "start",
      },
      {
        element: '[data-tour="calculadora-pr-periodo"]',
        title: "Início e término",
        description:
          "Informe datas e horários do atendimento. Use os atalhos de dia para períodos que atravessam a meia-noite.",
        side: "right",
        align: "center",
      },
      {
        element: '[data-tour="calculadora-pr-odometro"]',
        title: "Quilometragem opcional",
        description:
          "Preencha KM inicial e final para calcular a distância rodada e eventuais quilômetros excedentes.",
        side: "right",
        align: "center",
      },
      {
        element: '[data-tour="calculadora-pr-resultado"]',
        title: "Resultado e resumo",
        description:
          "Confira o total detalhado entre fixo, horas e km extras e copie a memória de cálculo pronta.",
        side: "left",
        align: "start",
      },
    ],
  },

  "/ferramentas/monta-mapas": {
    fallback: {
      title: "Monta Mapas",
      description:
        "Importe planilhas, crie pins, trace rotas, configure mapas de calor e exporte o resultado em PNG.",
    },
    steps: [
      {
        element: [
          '[data-tour="monta-mapas-abas"]',
          '[data-tour="monta-mapas-abrir-painel"]',
        ],
        title: "Abas do estúdio",
        description:
          "Alterne entre Planilha, Pins, Rotas, Calor e PNG para montar cada camada do seu mapa.",
        side: "right",
        align: "start",
      },
      {
        element: '[data-tour="monta-mapas-painel"]',
        title: "Configuração da camada",
        description:
          "Importe Excel/CSV, gerencie marcadores, configure trajetos, ajuste o calor ou salve o projeto em JSON.",
        side: "right",
        align: "center",
      },
      {
        element: '[data-tour="monta-mapas-modos"]',
        title: "Modos de interação",
        description:
          "Alternando entre Navegar, + Pin, + Rota e + Calor você marca pontos direto com cliques no mapa.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="monta-mapas-exportar"]',
        title: "Salvar imagem PNG",
        description:
          "Exporte rapidamente o enquadramento atual em PNG com título e legenda configurados na aba PNG.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="monta-mapas-estilos"]',
        title: "Estilo do mapa",
        description:
          "Troque o mapa base entre padrão, ruas ou satélite. Use o botão direito no mapa para atalhos rápidos.",
        side: "bottom",
        align: "end",
      },
    ],
  },

  "/ferramentas/sgr": {
    fallback: {
      title: "Mapa Operacional SGR",
      description:
        "Ative camadas de agentes e torres no painel lateral, aplique filtros e trace rotas operacionais.",
    },
    steps: [
      {
        element: ['[data-tour="sgr-abas"]', '[data-tour="sgr-abrir-painel"]'],
        title: "Camadas e rotas",
        description:
          "Alterne entre controlar cadastros com filtros ou montar rotas com múltiplas paradas no mapa.",
        side: "right",
        align: "start",
      },
      {
        element: '[data-tour="sgr-cadastros"]',
        title: "Bases operacionais",
        description:
          "Ligue ou desligue camadas de Agentes (AESIR e SCI2) e Torres de Telecom sob demanda.",
        side: "right",
        align: "start",
      },
      {
        element: '[data-tour="sgr-filtros"]',
        title: "Refinar busca",
        description:
          "Filtre os pins por texto, UF, status dos agentes e atributos específicos das torres ativas.",
        side: "right",
        align: "center",
      },
      {
        element: '[data-tour="sgr-rodape"]',
        title: "Contagem e cluster",
        description:
          "Acompanhe o total de pins visíveis e ative ou desative o Cluster para melhor performance.",
        side: "top",
        align: "start",
      },
      {
        element: '[data-tour="sgr-estilos"]',
        title: "Mapa base e atalhos",
        description:
          "Altere entre Padrão, Ruas e Satélite. Clique com botão direito no mapa para marcar rotas ou pedir apoio.",
        side: "bottom",
        align: "end",
      },
    ],
  },
};

export const OPERACIONAL_PAGE_TOURS = {
  "/escalas/minha-escala": {
    fallback: {
      title: "Minha Escala",
      description:
        "Consulte sua escala mensal, acompanhe feriados e folgas e solicite trocas diretamente pelo calendário.",
    },
    steps: [
      {
        element: '[data-tour="minha-escala-header"]',
        title: "Minha Escala",
        description:
          "Consulte sua escala mensal, folgas, feriados e previsão de pagamento. Use Atualizar para sincronizar alterações recentes.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="minha-escala-pendencias"]',
        title: "Trocas pendentes",
        description:
          "Responda aqui às trocas que aguardam sua escolha de data ou confirmação para seguir à supervisão.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="minha-escala-resumo"]',
        title: "Resumo e indicadores",
        description:
          "Veja os dados da sua escala ativa, a contagem de dias no mês e a previsão do 5º dia útil.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="minha-escala-calendario"]',
        title: "Calendário mensal",
        description:
          "Navegue pelos meses e clique nos dias para detalhes. Use o botão direito em dias elegíveis para solicitar trocas.",
        side: "top",
        align: "center",
      },
      {
        element: '[data-tour="minha-escala-detalhe"]',
        title: "Detalhes do dia",
        description:
          "Exibe o status completo, horário e avisos de feriado ou pagamento da data selecionada no calendário.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/escalas/aprovar-trocas": {
    fallback: {
      title: "Aprovação de Trocas",
      description:
        "Avalie solicitações de troca de plantão e Home Office encaminhadas pelas equipes.",
    },
    steps: [
      {
        element: '[data-tour="aprovar-trocas-header"]',
        title: "Aprovação de Trocas",
        description:
          "Gerencie e avalie solicitações de troca de plantão (12x36) e Home Office (5x2) encaminhadas pelas equipes.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="aprovar-trocas-kpis"]',
        title: "Resumo por status",
        description:
          "Acompanhe os totais por etapa e clique em qualquer indicador para filtrar a fila rapidamente.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="aprovar-trocas-filtros"]',
        title: "Busca e filtros",
        description:
          "Filtre por status, tipo de escala ou mês de referência e pesquise por colaborador, escala ou data.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="aprovar-trocas-lista"]',
        title: "Fila de solicitações",
        description:
          "Revise as datas propostas, pré-visualize o impacto na escala e aprove ou recuse pendências liberadas.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/rh/schedule": {
    fallback: {
      title: "Escalas e Operação",
      description:
        "Consulte a matriz consolidada de escalas, dias trabalhados e trocas aprovadas dos colaboradores.",
    },
    steps: [
      {
        element: '[data-tour="rh-schedule-header"]',
        title: "Escalas e Operação",
        description:
          "Visualize a matriz consolidada de escalas, plantões, folgas e trocas aprovadas de todos os colaboradores.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="rh-schedule-filtros"]',
        title: "Filtros e período",
        description:
          "Pesquise funcionários, filtre por diretoria, navegue entre meses ou defina um intervalo customizado de datas.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="rh-schedule-grade"]',
        title: "Matriz de escalas",
        description:
          "Confira o total de dias trabalhados por funcionário e passe o mouse nos ícones para ver horários e detalhes.",
        side: "top",
        align: "center",
      },
      {
        element: '[data-tour="rh-schedule-legenda"]',
        title: "Legenda de status",
        description:
          "Identifique rapidamente presencial, home office, plantões 12x36, folgas, feriados e dias alterados por troca.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/rh/historico-trocas": {
    fallback: {
      title: "Histórico de Trocas",
      description:
        "Consulte o registro completo de trocas de escala aprovadas e seus respectivos aprovadores.",
    },
    steps: [
      {
        element: '[data-tour="rh-historico-trocas-header"]',
        title: "Histórico de Trocas",
        description:
          "Acompanhe o registro consolidado de todas as trocas de escala aprovadas para conferência do RH.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="rh-historico-trocas-filtros"]',
        title: "Busca e filtros",
        description:
          "Pesquise por colaborador, diretoria ou data, e filtre por tipo de escala (12x36 ou 5x2) e mês.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="rh-historico-trocas-tabela"]',
        title: "Trocas aprovadas",
        description:
          "Confira solicitante, datas trocadas e colega envolvido. Clique no status Aprovado para ver quem aprovou e quando.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/recrutamento/agentes": {
    fallback: {
      title: "Agentes de Campo",
      description:
        "Consulte, cadastre e gerencie agentes de campo no AESIR e na base integrada SCI2.",
    },
    steps: [
      {
        element: '[data-tour="agentes-header"]',
        title: "Agentes de Campo",
        description:
          "Gerencie a base oficial de agentes de campo com contatos, chave PIX, grupo e geolocalização.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="agentes-novo"]',
        title: "Cadastrar agente",
        description:
          "Abra o painel lateral para cadastrar um novo agente e preencher endereço e coordenadas via CEP.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="agentes-abas"]',
        title: "Origens da base",
        description:
          "Alterne entre os agentes cadastrados no AESIR e a consulta integrada da base externa SCI2.",
        side: "bottom",
        align: "start",
      },
      {
        element: [
          '[data-tour="agentes-filtros"]',
          '[data-tour="agentes-sci2-filtros"]',
        ],
        title: "Busca e filtros",
        description:
          "Pesquise por nome, localidade, telefone ou código e filtre rapidamente por status ou classificação.",
        side: "bottom",
        align: "center",
      },
      {
        element: [
          '[data-tour="agentes-lista"]',
          '[data-tour="agentes-sci2-lista"]',
        ],
        title: "Lista de agentes",
        description:
          "Clique em qualquer linha para ver detalhes, editar, alterar status ou importar um agente do SCI2.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/recrutamento/recrutamento-agentes": {
    fallback: {
      title: "Recrutamento de Agentes",
      description:
        "Acompanhe o funil de pré-cadastros de agentes e as solicitações de apoio do SGR.",
    },
    steps: [
      {
        element: '[data-tour="recrutamento-header"]',
        title: "Recrutamento de Agentes",
        description:
          "Organize o funil de prospecção desde o pré-cadastro até a efetivação como agente de campo.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="recrutamento-novo"]',
        title: "Novo pré-cadastro",
        description:
          "Registre um candidato com CPF/CNPJ, categorias, localidade e criticidade para iniciar o acompanhamento.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="recrutamento-abas"]',
        title: "Abas do módulo",
        description:
          "Alterne entre o funil de Pré-Cadastros e a fila de Solicitações de Apoio vindas do SGR.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="recrutamento-filtros"]',
        title: "Filtros do funil",
        description:
          "Pesquise candidatos e filtre rapidamente por nível de criticidade ou etapa atual do processo.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="recrutamento-lista"]',
        title: "Demandas de recrutamento",
        description:
          "Clique em uma demanda para avançar etapas no stepper, registrar tratativas e efetivar candidatos prospectados.",
        side: "top",
        align: "center",
      },
      {
        element: '[data-tour="recrutamento-apoio"]',
        title: "Solicitações de Apoio",
        description:
          "Acompanhe demandas de apoio operacional do SGR e converta ocorrências diretamente em novos pré-cadastros.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/tickets/cliente/nova": {
    fallback: {
      title: "Nova Solicitação",
      description:
        "Selecione o tipo de solicitação disponível para o cliente e preencha os dados para abrir o chamado.",
    },
    steps: [
      {
        element: '[data-tour="nova-solicitacao-header"]',
        title: "Nova Solicitação",
        description:
          "Abra chamados usando os modelos e prazos de SLA habilitados para o seu cliente e time.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="nova-solicitacao-cliente"]',
        title: "Selecionar cliente",
        description:
          "Usuários internos podem escolher aqui o cliente para o qual desejam abrir a solicitação.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="nova-solicitacao-parametros"]',
        title: "Parâmetros iniciais",
        description:
          "Defina o time solicitante e escolha o tipo de solicitação para carregar o formulário correspondente.",
        side: "right",
        align: "start",
      },
      {
        element: '[data-tour="nova-solicitacao-formulario"]',
        title: "Formulário da solicitação",
        description:
          "Preencha o título, a localização, as perguntas configuradas e anexe arquivos complementares ao chamado.",
        side: "left",
        align: "start",
      },
      {
        element: '[data-tour="nova-solicitacao-enviar"]',
        title: "Abrir solicitação",
        description:
          "Revise os campos obrigatórios e clique em Abrir Solicitação para registrar o protocolo na fila.",
        side: "top",
        align: "end",
      },
    ],
  },

  "/tickets/interno/tratativas": {
    fallback: {
      title: "Fila de Tratativas",
      description:
        "Filtre solicitações abertas, personalize colunas e acesse os chamados para iniciar o atendimento.",
    },
    steps: [
      {
        element: '[data-tour="tratativas-header"]',
        title: "Fila de Tratativas",
        description:
          "Acompanhe as solicitações abertas na sua diretoria e acesse os chamados para iniciar o atendimento.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="tratativas-colunas"]',
        title: "Personalizar colunas",
        description:
          "Exiba, oculte ou reordene as colunas da tabela conforme sua preferência de operação.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="tratativas-filtros"]',
        title: "Filtros de busca",
        description:
          "Consulte o banco filtrando por texto, cliente, categoria, cidade, analista, status ou período.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="tratativas-tabela"]',
        title: "Lista de chamados",
        description:
          "Arraste os cabeçalhos para reordenar e clique em qualquer linha para ver detalhes e ir à tratativa.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/tickets/interno/tratativas/[id]": {
    fallback: {
      title: "Detalhes da Tratativa",
      description:
        "Acompanhe o resumo do ticket, avance etapas da trilha e interaja pelo chat de checkpoints.",
    },
    steps: [
      {
        element: '[data-tour="tratativa-detalhe-resumo"]',
        title: "Resumo do chamado",
        description:
          "Confira cliente, título, categoria, data de abertura, solicitante e o status atual da tratativa.",
        side: "right",
        align: "start",
      },
      {
        element: '[data-tour="tratativa-detalhe-ferramentas"]',
        title: "Marcos, Notas e Pagamentos",
        description:
          "Abra a linha do tempo de marcos, o bloco de notas interno ou o painel de pagamentos do ticket.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="tratativa-detalhe-dados"]',
        title: "Dados e anexos",
        description:
          "Consulte todas as respostas do formulário de abertura e visualize imagens ou arquivos enviados pelo cliente.",
        side: "right",
        align: "start",
      },
      {
        element: '[data-tour="tratativa-detalhe-status"]',
        title: "Assunção e etapas",
        description:
          "Assuma a tratativa para liberar o fluxo, avance pelas etapas da trilha ou registre suspensão e cancelamento.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="tratativa-detalhe-chat"]',
        title: "Chat de checkpoints",
        description:
          "Envie mensagens, arquivos e áudios em tempo real. Use o botão direito nas mensagens para responder ou criar marcos.",
        side: "left",
        align: "center",
      },
    ],
  },

  "/webmonitoramento/configuracao": {
    fallback: {
      title: "Configuração do Webmonitoramento",
      description:
        "Configure cidades, keywords, queries, perfis e parâmetros de coleta para cada módulo contratado.",
    },
    steps: [
      {
        element: '[data-tour="webmon-config-header"]',
        title: "Configuração do Webmonitoramento",
        description:
          "Defina os parâmetros de coleta para cada serviço de webmonitoramento contratado pelo cliente.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="webmon-config-selecao"]',
        title: "Cliente e módulo",
        description:
          "Escolha o cliente e alterne entre os módulos ativos (Sentimento, Cargas, Redes Sociais e Marketplaces).",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="webmon-config-editor"]',
        title: "Parâmetros do módulo",
        description:
          "Adicione cidades de interesse, keywords, queries, perfis ou buscas de marketplace conforme o serviço ativo.",
        side: "top",
        align: "center",
      },
      {
        element: '[data-tour="webmon-config-salvar"]',
        title: "Salvar alterações",
        description:
          "Após ajustar os parâmetros do módulo, clique aqui para salvar e sincronizar a configuração.",
        side: "bottom",
        align: "end",
      },
    ],
  },

  "/webmonitoramento/dashboards": {
    fallback: {
      title: "Dashboards de Webmonitoramento",
      description:
        "Explore KPIs, filtros e gráficos consolidados das menções coletadas pelo webmonitoramento.",
    },
    steps: [
      {
        element: '[data-tour="webmon-dashboards-header"]',
        title: "Dashboards de Webmonitoramento",
        description:
          "Acompanhe indicadores consolidados de menções, polaridade, preços, fontes e evolução temporal.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="webmon-dashboards-contexto"]',
        title: "Cliente e serviço",
        description:
          "Selecione o cliente e alterne entre os serviços de webmonitoramento contratados.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="webmon-dashboards-filtros"]',
        title: "Período e filtros",
        description:
          "Defina o intervalo de datas e filtre por sentimento, fonte, estado, marca ou classificação.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="webmon-dashboards-kpis"]',
        title: "Indicadores interativos",
        description:
          "Clique nos cartões de resumo para filtrar por polaridade ou abrir o detalhamento das publicações.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="webmon-dashboards-graficos"]',
        title: "Gráficos e drill-down",
        description:
          "Explore os gráficos de sentimento, fontes, cidades e evolução. Clique nos dados para inspecionar os itens.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/webmonitoramento/feed": {
    fallback: {
      title: "Feed de Monitoramento",
      description:
        "Acompanhe publicações coletadas em tempo real e filtre por período, região, categoria ou sentimento.",
    },
    steps: [
      {
        element: '[data-tour="webmon-feed-header"]',
        title: "Feed em tempo real",
        description:
          "Acompanhe publicações coletadas ao vivo, com destaque automático para novos itens recebidos em tempo real.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="webmon-feed-contexto"]',
        title: "Cliente e serviço",
        description:
          "Escolha o cliente e o tipo de webmonitoramento para carregar o fluxo de publicações correspondente.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="webmon-feed-filtros"]',
        title: "Período e filtros",
        description:
          "Ajuste o intervalo de datas e filtre por UF, cidades de interesse, categoria, sentimento ou busca livre.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="webmon-feed-lista"]',
        title: "Publicações coletadas",
        description:
          "Clique em uma publicação para ler o conteúdo completo, abrir o link original ou ajustar o sentimento.",
        side: "top",
        align: "center",
      },
    ],
  },
};

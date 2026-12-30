export const GERENCIA_PAGE_TOURS = {
  "/gerencia/portal-do-cliente/clientes": {
    fallback: {
      title: "Gestão de clientes",
      description:
        "Cadastre clientes, importe vínculos do SCI2 e configure times, módulos e solicitações permitidas.",
    },
    steps: [
      {
        element: '[data-tour="clientes-header"]',
        title: "Gestão de clientes",
        description:
          "Centralize o cadastro de clientes corporativos, seus times, módulos contratados e permissões de solicitação.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="clientes-acoes"]',
        title: "Cadastrar ou importar",
        description:
          "Crie um novo cliente manualmente ou traga um cadastro já existente diretamente do SCI2.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="clientes-busca"]',
        title: "Busca rápida",
        description:
          "Filtre clientes por nome, UEN, diretoria, time ou código vinculado do SCI2.",
        side: "bottom",
        align: "start",
      },
      {
        element: [
          '[data-tour="clientes-tabela"]',
          '[data-tour="clientes-vazio"]',
        ],
        title: "Lista de clientes",
        description:
          "Veja UEN, times, módulos ativos e permissões de cada cliente, além de editar ou excluir cadastros.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/gerencia/dop": {
    fallback: {
      title: "Configuração e plantão DOP",
      description:
        "Acompanhe os operadores ativos, distribua postos da equipe e configure clientes e tipos de atuação.",
    },
    steps: [
      {
        element: '[data-tour="dop-header"]',
        title: "Painel da DOP",
        description:
          "Acompanhe o plantão da DOP, atualize os dados ou acesse os padrões de arquivamento pelo topo.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="dop-plantao-atual"]',
        title: "Plantão em tempo real",
        description:
          "Veja em tempo real quais operadores estão ativos nos postos Alfa, Bravo e Charlie.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="dop-postos"]',
        title: "Distribuição de postos",
        description:
          "Arraste colaboradores da DOP para Alfa, Bravo ou Charlie e clique em Salvar Postos.",
        side: "top",
        align: "center",
      },
      {
        element: '[data-tour="dop-clientes"]',
        title: "Clientes no plantão",
        description:
          "Ative ou desative quais clientes da DOP ficam habilitados para acompanhamento no plantão.",
        side: "top",
        align: "start",
      },
      {
        element: '[data-tour="dop-atuacoes"]',
        title: "Tipos de atuações",
        description:
          "Adicione ou remova as categorias de atuação disponíveis para registro durante o plantão.",
        side: "top",
        align: "end",
      },
    ],
  },

  "/gerencia/dop/padroes-arquivamento": {
    fallback: {
      title: "Padrões de arquivamento",
      description:
        "Crie textos padronizados para o plantão da DOP e aprove ou remova sugestões enviadas.",
    },
    steps: [
      {
        element: '[data-tour="dop-padroes-header"]',
        title: "Padrões de arquivamento",
        description:
          "Gerencie os textos padronizados usados no plantão da DOP e avalie sugestões da equipe.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="dop-padroes-novo"]',
        title: "Novo padrão",
        description:
          "Cadastre um novo texto com título e descrição prontos para uso pelos operadores.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="dop-padroes-abas"]',
        title: "Aprovados e sugestões",
        description:
          "Alterne entre padrões já ativos no plantão e sugestões pendentes aguardando sua aprovação.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="dop-padroes-busca"]',
        title: "Filtrar padrões",
        description:
          "Pesquise rapidamente os padrões cadastrados por título, texto da descrição ou nome do autor.",
        side: "bottom",
        align: "start",
      },
      {
        element: [
          '[data-tour="dop-padroes-tabela"]',
          '[data-tour="dop-padroes-vazio"]',
        ],
        title: "Lista de textos",
        description:
          "Revise os textos padronizados, aprove sugestões pendentes ou exclua itens que não serão mais usados.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/gerencia/equipes": {
    fallback: {
      title: "Diretorias e UENs",
      description:
        "Organize diretorias e mantenha o vínculo atualizado de todas as UENs da empresa.",
    },
    steps: [
      {
        element: '[data-tour="equipes-header"]',
        title: "Diretorias e UENs",
        description:
          "Estruture as diretorias da empresa e gerencie o vínculo de cada UEN.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="equipes-acoes"]',
        title: "Nova diretoria ou UEN",
        description:
          "Cadastre novas diretorias ou vincule uma nova UEN à estrutura pelos botões de ação.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="equipes-busca"]',
        title: "Buscar na estrutura",
        description:
          "Encontre rapidamente uma diretoria ou descubra a qual diretoria uma UEN pertence.",
        side: "bottom",
        align: "start",
      },
      {
        element: [
          '[data-tour="equipes-tabela"]',
          '[data-tour="equipes-vazio"]',
        ],
        title: "Estrutura organizacional",
        description:
          "Clique em uma UEN para editá-la ou use as ações da linha para vincular, editar ou excluir diretorias.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/gerencia/escalas": {
    fallback: {
      title: "Configuração de escalas",
      description:
        "Cadastre e gerencie escalas 5x2 e 12x36, horários, dias de Home Office e colaboradores.",
    },
    steps: [
      {
        element: '[data-tour="escalas-header"]',
        title: "Configuração de escalas",
        description:
          "Gerencie escalas 5x2 e 12x36, horários de jornada, Home Office e vínculos da equipe.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="escalas-nova"]',
        title: "Cadastrar escala",
        description:
          "Crie uma nova escala definindo diretoria, modelo 5x2 ou 12x36, horários e colaboradores.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="escalas-filtros"]',
        title: "Filtros e busca",
        description:
          "Filtre por nome da escala ou colaborador, selecione uma diretoria ou escolha o tipo de jornada.",
        side: "bottom",
        align: "start",
      },
      {
        element: [
          '[data-tour="escalas-tabela"]',
          '[data-tour="escalas-vazio"]',
        ],
        title: "Escalas cadastradas",
        description:
          "Consulte horários, dias de Home Office e equipe ativa; visualize detalhes, edite ou exclua cada escala.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/gerencia/meu-time": {
    fallback: {
      title: "Meu Time e organogramas",
      description:
        "Crie organogramas, adicione colaboradores internos e organize os níveis hierárquicos da equipe.",
    },
    steps: [
      {
        element: '[data-tour="meu-time-header"]',
        title: "Meu Time e organogramas",
        description:
          "Organize colaboradores internos em níveis hierárquicos e defina relações opcionais de reporte direto.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="meu-time-novo"]',
        title: "Novo organograma",
        description:
          "Crie um novo organograma definindo nome, descrição e a diretoria de referência do time.",
        side: "bottom",
        align: "end",
      },
      {
        element: [
          '[data-tour="meu-time-controles"]',
          '[data-tour="meu-time-vazio"]',
        ],
        title: "Abas e controles",
        description:
          "Alterne entre organogramas, edite níveis, auto-classifique cards pelo cargo e salve suas alterações.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="meu-time-pool"]',
        title: "Colaboradores internos",
        description:
          "Filtre colaboradores por nome, diretoria ou UEN e arraste ou adicione cada pessoa ao time.",
        side: "right",
        align: "start",
      },
      {
        element: '[data-tour="meu-time-niveis"]',
        title: "Níveis hierárquicos",
        description:
          "Arraste os cards para cada faixa de cargo, reordene níveis e configure o superior direto.",
        side: "left",
        align: "start",
      },
    ],
  },

  "/gerencia/solicitacoes": {
    fallback: {
      title: "Configuração de solicitações",
      description:
        "Crie e gerencie modelos de solicitação com SLA, valores, trilhas de status e perguntas.",
    },
    steps: [
      {
        element: '[data-tour="solicitacoes-header"]',
        title: "Modelos de solicitações",
        description:
          "Padronize tipos de solicitação com SLA, valores, recursos adicionais, trilhas e perguntas dinâmicas.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="solicitacoes-nova"]',
        title: "Nova solicitação",
        description:
          "Crie um modelo configurando prazos, valor base, checklist operacional, trilha de status e formulário.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="solicitacoes-busca"]',
        title: "Buscar modelos",
        description:
          "Localize rapidamente qualquer modelo de solicitação pesquisando pelo nome ou pela descrição.",
        side: "bottom",
        align: "start",
      },
      {
        element: [
          '[data-tour="solicitacoes-tabela"]',
          '[data-tour="solicitacoes-vazio"]',
        ],
        title: "Solicitações configuradas",
        description:
          "Confira SLA, valor, recursos, trilha e quantidade de perguntas, além de editar ou excluir modelos.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/gerencia/usuarios/internos": {
    fallback: {
      title: "Usuários internos",
      description:
        "Cadastre colaboradores internos, vincule UENs e controle perfis e bloqueios de acesso.",
    },
    steps: [
      {
        element: '[data-tour="usuarios-header"]',
        title: "Usuários internos",
        description:
          "Gerencie os acessos dos colaboradores internos, seus cargos, UENs e perfis no sistema.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="usuarios-novo"]',
        title: "Cadastrar colaborador",
        description:
          "Crie uma nova conta interna definindo avatar, cargo, UEN, perfil de acesso e notificações.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="usuarios-busca"]',
        title: "Buscar colaborador",
        description:
          "Filtre rapidamente os colaboradores cadastrados por nome, e-mail, cargo, UEN ou diretoria.",
        side: "bottom",
        align: "start",
      },
      {
        element: [
          '[data-tour="usuarios-tabela"]',
          '[data-tour="usuarios-vazio"]',
        ],
        title: "Lista de colaboradores",
        description:
          "Consulte UEN, diretoria e perfil de cada colaborador, além de editar dados ou bloquear acessos.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/gerencia/portal-do-cliente/usuarios": {
    fallback: {
      title: "Usuários do Portal do Cliente",
      description:
        "Gerencie contas externas de clientes, seus times e o acesso ao Portal do Cliente.",
    },
    steps: [
      {
        element: '[data-tour="usuarios-header"]',
        title: "Usuários de clientes",
        description:
          "Gerencie contas externas vinculadas a clientes, seus times e o acesso ao Portal do Cliente.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="usuarios-grupos-link"]',
        title: "Grupos de acesso",
        description:
          "Abra os grupos de acesso do Portal do Cliente para configurar quais rotas cada perfil pode usar.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="usuarios-novo"]',
        title: "Cadastrar usuário cliente",
        description:
          "Crie uma nova conta externa vinculando cliente, time de atendimento e grupo de acesso.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="usuarios-busca"]',
        title: "Filtrar usuários",
        description:
          "Pesquise contas externas por nome, e-mail, cargo, cliente, time ou grupo de acesso.",
        side: "bottom",
        align: "start",
      },
      {
        element: [
          '[data-tour="usuarios-tabela"]',
          '[data-tour="usuarios-vazio"]',
        ],
        title: "Contas de clientes",
        description:
          "Os usuários são separados por cliente na tabela. Use o filtro no cabeçalho da coluna Cliente / Time para filtrar por empresa, além de editar ou bloquear acessos.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/gerencia/portal-do-cliente/grupos-acesso": {
    fallback: {
      title: "Grupos de acesso do Portal do Cliente",
      description:
        "Configure perfis de acesso ao Portal do Cliente e permissões individuais das contas de clientes.",
    },
    steps: [
      {
        element: '[data-tour="grupos-acesso-header"]',
        title: "Grupos do Portal do Cliente",
        description:
          "Centralize os grupos de acesso do Portal do Cliente e as permissões individuais de usuários externos.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="grupos-acesso-novo-grupo"]',
        title: "Novo grupo de cliente",
        description:
          "Cadastre um novo grupo definindo os módulos do Portal do Cliente autorizados e os usuários vinculados.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="grupos-acesso-abas"]',
        title: "Abas de gestão",
        description:
          "Alterne entre grupos de acesso do Portal do Cliente e permissões individuais por usuário cliente.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="grupos-acesso-filtros"]',
        title: "Busca e filtros",
        description:
          "Filtre grupos por nome ou diretoria. Na aba Permissões do Usuário, pesquise por texto e use o filtro por cliente no cabeçalho da tabela.",
        side: "bottom",
        align: "start",
      },
      {
        element: [
          '[data-tour="grupos-acesso-tabela"]',
          '[data-tour="grupos-acesso-vazio"]',
        ],
        title: "Listagem e ações",
        description:
          "Gerencie membros, edite módulos autorizados ou ajuste permissões individuais diretamente na lista.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/gerencia/usuarios/grupos-acesso": {
    fallback: {
      title: "Acessos e permissões internos",
      description:
        "Configure grupos de acesso internos, gerencie permissões de colaboradores e mantenha o catálogo de ações.",
    },
    steps: [
      {
        element: '[data-tour="grupos-acesso-header"]',
        title: "Acessos e permissões internos",
        description:
          "Centralize grupos internos, permissões individuais de colaboradores e o catálogo de ações visíveis para sua diretoria.",
        side: "bottom",
        align: "start",
      },
      {
        element: [
          '[data-tour="grupos-acesso-novo-grupo"]',
          '[data-tour="grupos-acesso-nova-permissao"]',
        ],
        title: "Novo cadastro",
        description:
          "Cadastre um novo grupo interno ou crie uma nova permissão no catálogo da sua diretoria.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="grupos-acesso-abas"]',
        title: "Abas de gestão",
        description:
          "Alterne entre grupos de acesso internos, permissões individuais por colaborador e o catálogo de permissões.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="grupos-acesso-filtros"]',
        title: "Busca e filtros",
        description:
          "Filtre rapidamente grupos, colaboradores ou permissões por texto, diretoria ou categoria.",
        side: "bottom",
        align: "start",
      },
      {
        element: [
          '[data-tour="grupos-acesso-tabela"]',
          '[data-tour="grupos-acesso-vazio"]',
        ],
        title: "Listagem e ações",
        description:
          "Gerencie membros, ajuste permissões de cada colaborador ou edite itens diretamente na lista.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/gerencia/usuarios/prestadores": {
    fallback: {
      title: "Usuários prestadores",
      description:
        "Módulo em desenvolvimento. Use os atalhos para gerenciar usuários internos, clientes e grupos de acesso.",
    },
    steps: [
      {
        element: '[data-tour="prestadores-header"]',
        title: "Usuários prestadores",
        description:
          "Espaço reservado para o futuro cadastro e controle de acesso de prestadores externos.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="prestadores-atalhos"]',
        title: "Atalhos rápidos",
        description:
          "Acesse diretamente os módulos ativos de usuários internos ou usuários de clientes.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="prestadores-aviso"]',
        title: "Módulo em breve",
        description:
          "Acompanhe o status deste recurso e use os atalhos abaixo para gerenciar usuários e grupos.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/gerencia/valores": {
    fallback: {
      title: "Valores e acionamentos",
      description:
        "Configure tipos de acionamento, valores fixos, franquias de horas e KM e tarifas excedentes.",
    },
    steps: [
      {
        element: '[data-tour="valores-header"]',
        title: "Valores e acionamentos",
        description:
          "Parametrize valores fixos, franquias de horas e KM e tarifas excedentes por acionamento.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="valores-novo"]',
        title: "Novo acionamento",
        description:
          "Cadastre um tipo de acionamento definindo valor base, franquias inclusas e cobranças adicionais.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="valores-busca"]',
        title: "Buscar acionamento",
        description:
          "Pesquise rapidamente pelo nome do tipo de acionamento na tabela de valores.",
        side: "bottom",
        align: "start",
      },
      {
        element: [
          '[data-tour="valores-tabela"]',
          '[data-tour="valores-vazio"]',
        ],
        title: "Tabela de tarifas",
        description:
          "Compare valor fixo, franquias e tarifas adicionais de cada tipo e edite ou exclua registros.",
        side: "top",
        align: "center",
      },
    ],
  },
};

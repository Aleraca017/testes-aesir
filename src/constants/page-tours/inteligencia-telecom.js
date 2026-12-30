export const INTELIGENCIA_TELECOM_PAGE_TOURS = {
  "/inteligencia/telecom/controle/checklists": {
    fallback: {
      title: "Checklist de Sites",
      description:
        "Verifique anormalidades nos sites a cada janela de 6 horas e acompanhe o histórico de preenchimentos.",
    },
    steps: [
      {
        element: '[data-tour="telecom-checklists-header"]',
        title: "Checklist de Sites (6h)",
        description:
          "Gerencie a verificação periódica de anormalidades nos sites Odeen a cada ciclo de 6 horas.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="telecom-checklists-actions"]',
        title: "Ações e Finalização",
        description:
          "Consulte o histórico com dashboard, atualize os dados e finalize o checklist após verificar todos os sites.",
        side: "bottom",
        align: "end",
      },
      {
        element: [
          '[data-tour="telecom-checklists-kpis"]',
          '[data-tour="telecom-checklists-lock"]',
        ],
        title: "Resumo e Trava de 6h",
        description:
          "Acompanhe o progresso e anormalidades em aberto, ou veja a contagem regressiva quando o ciclo estiver bloqueado.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="telecom-checklists-filters"]',
        title: "Filtros e Busca",
        description:
          "Filtre sites pendentes, verificados ou com anormalidades e pesquise por nome, MSAN ou UF.",
        side: "bottom",
        align: "start",
      },
      {
        element: [
          '[data-tour="telecom-checklists-sites"]',
          '[data-tour="telecom-checklists-history"]',
        ],
        title: "Verificação e Histórico",
        description:
          "Clique em cada site para confirmar o status ou registrar falhas; com a trava ativa, revise os últimos checklists.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/inteligencia/telecom/controle/furtos": {
    fallback: {
      title: "Furtos e Saving",
      description:
        "Acompanhe ocorrências evitadas e furtos registrados, com cálculo de valores e evolução mensal.",
    },
    steps: [
      {
        element: '[data-tour="telecom-furtos-header"]',
        title: "Furtos e Saving",
        description:
          "Monitore ocorrências de furto, ações de saving e o impacto financeiro nos sites monitorados.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="telecom-furtos-new"]',
        title: "Novo Registro",
        description:
          "Cadastre um novo furto ou saving com cálculo automático do valor a partir do site selecionado.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="telecom-furtos-kpis"]',
        title: "Indicadores Principais",
        description:
          "Veja totais de savings, furtos, taxa de efetividade e o saldo protegido líquido acumulado.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="telecom-furtos-chart"]',
        title: "Evolução de 12 Meses",
        description:
          "Compare mensalmente a quantidade e o valor de savings e furtos passando o cursor sobre as barras.",
        side: "top",
        align: "center",
      },
      {
        element: '[data-tour="telecom-furtos-table"]',
        title: "Filtros e Registros",
        description:
          "Alterne entre savings e furtos, aplique filtros por UF, tipo ou período e gerencie cada ocorrência.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/inteligencia/telecom/controle/sites/gerais": {
    fallback: {
      title: "Sites Gerais",
      description:
        "Consulte bases externas de sites em modo somente leitura e visualize localizações no mapa.",
    },
    steps: [
      {
        element: '[data-tour="telecom-sites-gerais-header"]',
        title: "Base de Sites Gerais",
        description:
          "Consulte sites de bases externas em modo somente leitura para apoio rápido às operações.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="telecom-sites-gerais-tabs"]',
        title: "Fontes de Dados",
        description:
          "Alterne entre as bases I-Systems TIM, IHS Towers e SBA Towers com contagem total atualizada.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="telecom-sites-gerais-filters"]',
        title: "Busca e Filtros",
        description:
          "Pesquise por código, MSAN, armário ou endereço e refine por UF, tipo, detentora e status.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="telecom-sites-gerais-table"]',
        title: "Lista e Mapa do Site",
        description:
          "Clique em qualquer linha da tabela para abrir os detalhes completos e a localização no Google Maps.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/inteligencia/telecom/controle/sites/odeen": {
    fallback: {
      title: "Sites Odeen",
      description:
        "Gerencie o cadastro de sites monitorados, dispositivos vinculados, infraestrutura e localização no mapa.",
    },
    steps: [
      {
        element: '[data-tour="telecom-sites-odeen-header"]',
        title: "Gestão de Sites Odeen",
        description:
          "Centralize os sites protegidos pela Odeen com dados técnicos, infraestrutura e geolocalização.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="telecom-sites-odeen-new"]',
        title: "Cadastrar Novo Site",
        description:
          "Adicione um novo site com cliente, coordenadas, proteção, equipamentos e dispositivos vinculados.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="telecom-sites-odeen-kpis"]',
        title: "Resumo da Base",
        description:
          "Acompanhe o total de sites cadastrados, ativos, inativos e a soma de dispositivos vinculados.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="telecom-sites-odeen-filters"]',
        title: "Filtros Avançados",
        description:
          "Filtre por status, MSAN, armário, cliente, UF, equipamento protegido, tipo de proteção e monitoramento.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="telecom-sites-odeen-table"]',
        title: "Tabela de Sites",
        description:
          "Clique em um site para ver o mapa e dispositivos, ou use os ícones laterais para editar e excluir.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/inteligencia/telecom/manutencao/configuracao": {
    fallback: {
      title: "Configuração dos Relatórios",
      description:
        "Personalize as fases, perguntas e exigências de mídia dos relatórios preenchidos em campo.",
    },
    steps: [
      {
        element: '[data-tour="telecom-manutencao-config-header"]',
        title: "Configuração do Formulário",
        description:
          "Personalize a estrutura dos relatórios de campo e veja se o schema atual é padrão ou editado.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="telecom-manutencao-config-actions"]',
        title: "Salvar ou Restaurar",
        description:
          "Salve suas alterações para novos relatórios, recarregue os dados ou restaure o padrão do sistema.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="telecom-manutencao-config-fases"]',
        title: "Fases do Preenchimento",
        description:
          "Selecione uma fase para editar, adicione novas etapas e reordene ou remova fases do fluxo.",
        side: "right",
        align: "start",
      },
      {
        element: '[data-tour="telecom-manutencao-config-editor"]',
        title: "Editor de Campos",
        description:
          "Configure títulos, tipos de pergunta, obrigatoriedade de fotos ou vídeos e opções de checklist.",
        side: "left",
        align: "start",
      },
    ],
  },

  "/inteligencia/telecom/manutencao/relatorios": {
    fallback: {
      title: "Relatórios de Manutenção",
      description:
        "Acompanhe a saúde dos sites, abra novos relatórios para técnicos e finalize envios de campo.",
    },
    steps: [
      {
        element: '[data-tour="telecom-manutencao-relatorios-header"]',
        title: "Relatórios de Manutenção",
        description:
          "Acompanhe solicitações enviadas a campo, valide registros recebidos e conclua atendimentos.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="telecom-manutencao-relatorios-actions"]',
        title: "Ações Principais",
        description:
          "Atualize a lista, personalize o formulário de campo ou crie um novo relatório de manutenção.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="telecom-manutencao-relatorios-dashboard"]',
        title: "Saúde dos Sites (60d)",
        description:
          "Veja a cobertura de manutenção nos últimos 60 dias e identifique sites próximos do vencimento.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="telecom-manutencao-relatorios-filters"]',
        title: "Busca Rápida e Filtros Ativos",
        description:
          "Use a busca rápida sobre os relatórios carregados e acompanhe ou remova os chips de filtros ativos.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="telecom-manutencao-relatorios-table"]',
        title: "Tabela com Filtros nos Cabeçalhos",
        description:
          "Filtre diretamente nos cabeçalhos das colunas por período, ordenação, site, cliente, prestador, serviço, gabinete e status. Clique em qualquer linha para abrir os detalhes.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/inteligencia/telecom/manutencao/relatorios/novo": {
    fallback: {
      title: "Novo Relatório",
      description:
        "Preencha site, prestador, dados técnicos e datas para gerar o link de preenchimento em campo.",
    },
    steps: [
      {
        element: '[data-tour="telecom-manutencao-novo-header"]',
        title: "Abertura de Relatório",
        description:
          "Configure as informações iniciais do atendimento para gerar o link seguro enviado ao técnico.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="telecom-manutencao-novo-site"]',
        title: "Site e Prestador",
        description:
          "Selecione o site atendido e o técnico responsável; cliente, MSAN e endereço são preenchidos automaticamente.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="telecom-manutencao-novo-tecnicos"]',
        title: "Dados Técnicos",
        description:
          "Defina tipo de serviço, sub-status, gabinete, rede, quantidade de MSAN, CA e itens de proteção.",
        side: "top",
        align: "center",
      },
      {
        element: '[data-tour="telecom-manutencao-novo-datas"]',
        title: "Cronograma",
        description:
          "Informe data e horário de início, fotos e fim previstos para o atendimento em campo.",
        side: "top",
        align: "center",
      },
      {
        element: '[data-tour="telecom-manutencao-novo-submit"]',
        title: "Gerar Link Seguro",
        description:
          "Salve o relatório para gerar e copiar o link criptografado que o técnico usará em campo.",
        side: "top",
        align: "end",
      },
    ],
  },

  "/inteligencia/telecom/manutencao/relatorios/[id]": {
    fallback: {
      title: "Detalhes do Relatório",
      description:
        "Revise dados da abertura, fotos e vídeos de campo, finalize internamente e acompanhe o pagamento.",
    },
    steps: [
      {
        element: '[data-tour="telecom-manutencao-detalhe-header"]',
        title: "Status do Relatório",
        description:
          "Confira o andamento atual do atendimento, o site vinculado e quem realizou a abertura.",
        side: "bottom",
        align: "start",
      },
      {
        element: [
          '[data-tour="telecom-manutencao-detalhe-link"]',
          '[data-tour="telecom-manutencao-detalhe-finalizar"]',
        ],
        title: "Próxima Ação",
        description:
          "Gere um novo link de preenchimento em campo ou finalize internamente com nota e pagamento.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="telecom-manutencao-detalhe-basicos"]',
        title: "Dados da Abertura",
        description:
          "Consulte site, cliente, MSAN, prestador, escopo técnico, datas e atalho para o Google Maps.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="telecom-manutencao-detalhe-campo"]',
        title: "Preenchimento de Campo",
        description:
          "Revise respostas por fase, checklist e clique nas fotos ou vídeos enviados pelo técnico para ampliar.",
        side: "top",
        align: "center",
      },
      {
        element: '[data-tour="telecom-manutencao-detalhe-finalizacao"]',
        title: "Validação e Conclusão",
        description:
          "Consulte a nota atribuída, dupla validação, observações finais e o resumo do pagamento vinculado.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/inteligencia/telecom/manutencao/tecnicos": {
    fallback: {
      title: "Técnicos de Manutenção",
      description:
        "Cadastre e gerencie os técnicos internos disponíveis como prestadores nos relatórios de manutenção.",
    },
    steps: [
      {
        element: '[data-tour="telecom-manutencao-tecnicos-header"]',
        title: "Técnicos de Manutenção",
        description:
          "Gerencie os técnicos internos habilitados para atuar como prestadores nos relatórios de campo.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="telecom-manutencao-tecnicos-new"]',
        title: "Cadastrar Técnico",
        description:
          "Adicione um novo técnico informando nome completo, CPF ou RG, telefone e status ativo.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="telecom-manutencao-tecnicos-kpis"]',
        title: "Resumo da Equipe",
        description:
          "Visualize rapidamente o total de técnicos cadastrados, quantos estão ativos e quantos inativos.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="telecom-manutencao-tecnicos-filters"]',
        title: "Status e Busca",
        description:
          "Alterne entre todos, ativos ou inativos e localize técnicos por nome, documento ou telefone.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="telecom-manutencao-tecnicos-table"]',
        title: "Lista de Técnicos",
        description:
          "Consulte dados de contato e use as ações à direita para editar informações ou remover cadastros.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/inteligencia/telecom/plantao/atual": {
    fallback: {
      title: "Plantão Operacional DIPS",
      description:
        "Assuma e encerre turnos, registre sites com problemas e compartilhe avisos e anotações da equipe.",
    },
    steps: [
      {
        element: '[data-tour="telecom-plantao-atual-header"]',
        title: "Plantão Operacional DIPS",
        description:
          "Controle a passagem de turno, ocorrências de sites e a comunicação diária entre plantonistas.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="telecom-plantao-atual-actions"]',
        title: "Atualizar e Histórico",
        description:
          "Atualize o status do plantão e abra o painel de logs e turnos encerrados anteriormente.",
        side: "bottom",
        align: "end",
      },
      {
        element: [
          '[data-tour="telecom-plantao-atual-status"]',
          '[data-tour="telecom-plantao-atual-assumir"]',
          '[data-tour="telecom-plantao-atual-bloqueado"]',
        ],
        title: "Controle do Turno",
        description:
          "Veja quem está no plantão, assuma quando estiver livre ou salve e encerre o turno ativo.",
        side: "bottom",
        align: "center",
      },
      {
        element: [
          '[data-tour="telecom-plantao-atual-ocorrencias"]',
          '[data-tour="telecom-plantao-atual-ultima-passagem"]',
        ],
        title: "Ocorrências e Passagem",
        description:
          "Registre sites afetados e recados para o próximo plantonista, ou consulte a última passagem de turno.",
        side: "top",
        align: "center",
      },
      {
        element: '[data-tour="telecom-plantao-atual-quadros"]',
        title: "Quadros da Equipe",
        description:
          "Publique avisos gerais com confirmação de leitura e gerencie anotações rápidas compartilhadas com auditoria.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/inteligencia/telecom/plantao/octadesk": {
    fallback: {
      title: "Central Octadesk",
      description:
        "Acompanhe e responda conversas do Octadesk em tempo real diretamente pelo plantão.",
    },
    steps: [
      {
        element: '[data-tour="telecom-octadesk-header"]',
        title: "Central Octadesk",
        description:
          "Atenda conversas do Octadesk em tempo real sem sair do painel operacional do plantão.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="telecom-octadesk-sync"]',
        title: "Sincronização e Alertas",
        description:
          "Acompanhe o status da conexão ao vivo e ative notificações no Windows para novas mensagens.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="telecom-octadesk-lista"]',
        title: "Lista de Conversas",
        description:
          "Filtre chats ativos ou encerrados, pesquise contatos e clique em uma conversa para atender.",
        side: "right",
        align: "start",
      },
      {
        element: '[data-tour="telecom-octadesk-conversa"]',
        title: "Painel de Atendimento",
        description:
          "Leia o histórico completo, envie respostas ou notas internas e encerre a conversa ao concluir.",
        side: "left",
        align: "start",
      },
    ],
  },

  "/inteligencia/telecom/tecnicos/acessos": {
    fallback: {
      title: "Acessos de Técnicos",
      description:
        "Registre entradas e saídas de técnicos nos sites com controle de credencial e serviço.",
    },
    steps: [
      {
        element: '[data-tour="telecom-tecnicos-acessos-header"]',
        title: "Acessos de Técnicos",
        description:
          "Controle em tempo real quem está em campo nos sites, qual credencial usou e o serviço executado.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="telecom-tecnicos-acessos-new"]',
        title: "Registrar Entrada",
        description:
          "Lance uma nova entrada escolhendo site, técnico, empresa, credencial, serviço e status de aprovação.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="telecom-tecnicos-acessos-search"]',
        title: "Busca e Contagem",
        description:
          "Localize rapidamente técnicos ativos em site por nome, documento, MSAN ou código da credencial.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="telecom-tecnicos-acessos-table"]',
        title: "Técnicos em Site",
        description:
          "Acompanhe os acessos em andamento e clique em Registrar Saída assim que o técnico deixar o local.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/inteligencia/telecom/tecnicos/historico": {
    fallback: {
      title: "Histórico de Acessos",
      description:
        "Consulte acessos anteriores de técnicos filtrando por período, site, técnico, credencial e status.",
    },
    steps: [
      {
        element: '[data-tour="telecom-tecnicos-historico-header"]',
        title: "Histórico de Acessos",
        description:
          "Consulte acessos passados e em andamento com pesquisa direta no banco e paginação.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="telecom-tecnicos-historico-dashboard"]',
        title: "Dashboard Interativa",
        description:
          "Clique em qualquer KPI, barra do gráfico, credencial, turno, site, serviço, empresa ou técnico para filtrar a própria dashboard e a tabela simultaneamente.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="telecom-tecnicos-historico-filters"]',
        title: "Busca Rápida e Filtros Ativos",
        description:
          "Use a busca rápida sobre os registros carregados e acompanhe ou remova os chips de filtros ativos.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="telecom-tecnicos-historico-table"]',
        title: "Tabela com Filtros nos Cabeçalhos",
        description:
          "Filtre diretamente nos cabeçalhos das colunas por técnico, site, MSAN, empresa, credencial, serviço, período, turno, saída, status e abertura.",
        side: "top",
        align: "center",
      },
    ],
  },
};

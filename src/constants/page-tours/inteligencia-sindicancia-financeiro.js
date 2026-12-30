export const INTELIGENCIA_SINDICANCIA_FINANCEIRO_PAGE_TOURS = {
  "/inteligencia/financeiro/faturamento": {
    fallback: {
      title: "Financeiro — Faturamento",
      description:
        "Navegue pelos meses, filtre por UEN ou status e acompanhe os valores a receber e pagos de cada solicitação.",
    },
    steps: [
      {
        element: '[data-tour="faturamento-header"]',
        title: "Financeiro — Faturamento",
        description:
          "Visão simplificada do faturamento mensal por solicitação, mostrando automaticamente o que entra pela abertura ou pela conclusão.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="faturamento-periodo"]',
        title: "Escolha do Mês",
        description:
          "Use as setas para avançar ou voltar de mês, ou abra o seletor para escolher um período específico ou Todo o período.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="faturamento-uen-tabs"]',
        title: "Separar por UEN",
        description:
          "Alterne entre Todas, Sindicância (NS), Telecom (NST) e Investigações Diversas (NID).",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="faturamento-kpis"]',
        title: "Resumo do Mês",
        description:
          "Confira rapidamente o total a receber, o total pago, o saldo e quantas solicitações estão pendentes para faturar.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="faturamento-filtros"]',
        title: "Filtros Simples",
        description:
          "Clique nos botões de status ou pesquise por protocolo, cliente ou serviço para encontrar qualquer solicitação.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="faturamento-tabela"]',
        title: "Lista de Solicitações",
        description:
          "Altere o status financeiro direto na linha ou clique em qualquer linha para ver todos os detalhes, o código do relatório, a regra de competência e os pagamentos no painel.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/inteligencia/financeiro/lancamentos": {
    fallback: {
      title: "Financeiro — Lançamentos",
      description:
        "Filtre solicitações de pagamento por UEN, consulte detalhes e realize lançamentos Soft ou no SCi2.",
    },
    steps: [
      {
        element: '[data-tour="lancamentos-header"]',
        title: "Lançamentos Financeiros",
        description:
          "Acompanhe as solicitações de pagamento por UEN e atualize a listagem quando precisar.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="lancamentos-uen-tabs"]',
        title: "Abas por UEN",
        description:
          "Alterne entre Sindicância, Telecom e Investigações Diversas com a contagem de solicitações em cada frente.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="lancamentos-kpis"]',
        title: "Indicadores de Pagamento",
        description:
          "Resumo do valor total, solicitações pendentes, valores extras, adicionais e notas fiscais do recorte atual.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="lancamentos-filtros"]',
        title: "Busca Rápida e Filtros Ativos",
        description:
          "Use a busca rápida sobre os pagamentos carregados e acompanhe ou remova os chips de filtros ativos.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="lancamentos-tabela"]',
        title: "Tabela com Filtros nos Cabeçalhos",
        description:
          "Filtre diretamente nos cabeçalhos das colunas por referência, agente, cliente, tipo, adicionais, NF, período, ordenação e status. Clique em uma linha para abrir os detalhes ou use Soft e SCi2 para lançar.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/inteligencia/sindicancia/configuracao": {
    fallback: {
      title: "Configurações de Sindicância",
      description:
        "Escolha uma categoria no menu lateral, edite os parâmetros desejados e salve as alterações.",
    },
    steps: [
      {
        element: '[data-tour="sindicancia-config-header"]',
        title: "Configurações de Sindicância",
        description:
          "Centralize tipos de evento, analistas da diretoria DIPS e prazos padrão de cada cliente.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="sindicancia-config-categorias"]',
        title: "Categorias de Configuração",
        description:
          "Navegue entre Tipo de Evento, Analistas de Sindicância e Prazos por Cliente.",
        side: "right",
        align: "start",
      },
      {
        element: '[data-tour="sindicancia-config-painel"]',
        title: "Painel de Edição",
        description:
          "Adicione ou remova itens, vincule analistas ao SCI2 e ajuste os prazos em dias por cliente.",
        side: "left",
        align: "start",
      },
      {
        element: '[data-tour="sindicancia-config-acoes"]',
        title: "Recarregar e Salvar",
        description:
          "Confira se há pendências, recarregue os dados ou clique em Salvar Alterações para aplicar.",
        side: "bottom",
        align: "end",
      },
    ],
  },

  "/inteligencia/sindicancia/integracao": {
    fallback: {
      title: "Integração de Sindicâncias (SCI2)",
      description:
        "Escolha um período, busque os casos no SCI2, selecione os novos registros e confirme a importação.",
    },
    steps: [
      {
        element: '[data-tour="sindicancia-integracao-header"]',
        title: "Integração com SCI2",
        description:
          "Consulte sindicâncias do SCI2 por período, revise os dados mapeados e importe para o AESIR.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="sindicancia-integracao-periodo"]',
        title: "Período da Consulta",
        description:
          "Defina as datas inicial e final no calendário e clique em Buscar Sindicâncias.",
        side: "right",
        align: "start",
      },
      {
        element: '[data-tour="sindicancia-integracao-filtros"]',
        title: "Busca e Filtros",
        description:
          "Filtre os casos retornados por texto ou alterne entre Todos, Novos e Já no banco.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="sindicancia-integracao-tabela"]',
        title: "Pré-visualização e Seleção",
        description:
          "Marque os casos pendentes que deseja importar e clique em Ver para conferir os campos.",
        side: "top",
        align: "center",
      },
      {
        element: '[data-tour="sindicancia-integracao-importar"]',
        title: "Importar Selecionadas",
        description:
          "Revise o resumo dos casos marcados e confirme a gravação no banco do AESIR.",
        side: "bottom",
        align: "end",
      },
    ],
  },

  "/inteligencia/sindicancia/metas": {
    fallback: {
      title: "Metas de Sindicâncias",
      description:
        "Selecione o mês de referência para acompanhar bônus, pilares de desempenho, feedbacks e desvios de prazo.",
    },
    steps: [
      {
        element: '[data-tour="sindicancia-metas-mes"]',
        title: "Mês de Referência",
        description:
          "Alterne entre os meses para consultar a apuração de metas e o bônus consolidado.",
        side: "bottom",
        align: "end",
      },
      {
        element: '[data-tour="sindicancia-metas-pilares"]',
        title: "Bônus e Três Pilares",
        description:
          "Acompanhe o bônus consolidado e o resultado em Recebimento, Saúde de Entrega (98%) e Feedbacks.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="sindicancia-metas-analise"]',
        title: "Evolução e Desempenho",
        description:
          "Compare o volume M-3 a M com a meta e clique em analistas ou clientes para filtrar.",
        side: "top",
        align: "center",
      },
      {
        element: '[data-tour="sindicancia-metas-fora-prazo"]',
        title: "Fora de Saúde",
        description:
          "Veja os casos atrasados ou entregues fora do prazo que impactam a meta mensal de 98%.",
        side: "top",
        align: "center",
      },
      {
        element: '[data-tour="sindicancia-metas-visao-geral"]',
        title: "Visão Geral do Mês",
        description:
          "Filtre todas as sindicâncias recebidas no mês e dê duplo clique em uma linha para ver detalhes.",
        side: "top",
        align: "center",
      },
    ],
  },

  "/inteligencia/sindicancia/nova": {
    fallback: {
      title: "Nova Sindicância",
      description:
        "Preencha os dados da solicitação, veículo e relato, confira o resumo lateral e clique em Abrir Sindicância.",
    },
    steps: [
      {
        element: '[data-tour="sindicancia-nova-header"]',
        title: "Nova Sindicância",
        description:
          "Abra sindicâncias simultaneamente no SCI2 e no AESIR ou atualize as listas de apoio.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="sindicancia-nova-solicitacao"]',
        title: "Dados da Solicitação",
        description:
          "Escolha cliente, solicitante, tipo de evento, modalidade e a data dos fatos.",
        side: "right",
        align: "start",
      },
      {
        element: '[data-tour="sindicancia-nova-veiculo"]',
        title: "Veículo e Localização",
        description:
          "Informe tipo de veículo, placa, marca, modelo, estado e cidade da ocorrência.",
        side: "right",
        align: "start",
      },
      {
        element: '[data-tour="sindicancia-nova-relato"]',
        title: "Associado e Relato",
        description:
          "Preencha o nome do associado e descreva os fatos relevantes para a equipe de inteligência.",
        side: "right",
        align: "start",
      },
      {
        element: '[data-tour="sindicancia-nova-resumo"]',
        title: "Resumo e Abertura",
        description:
          "Confira o progresso, a referência externa automática e clique em Abrir Sindicância para enviar.",
        side: "left",
        align: "start",
      },
    ],
  },

  "/inteligencia/sindicancia/tratar": {
    fallback: {
      title: "Tratativas de Sindicâncias",
      description:
        "Use os dashboards e filtros de coluna para localizar casos e abra a linha para atualizar o andamento.",
    },
    steps: [
      {
        element: '[data-tour="sindicancia-tratar-header"]',
        title: "Tratativas de Sindicâncias",
        description:
          "Acompanhe o status em tempo real, exiba ou oculte os dashboards e atualize a fila.",
        side: "bottom",
        align: "start",
      },
      {
        element: '[data-tour="sindicancia-tratar-dashboards"]',
        title: "Dashboards Interativos",
        description:
          "Monitore saúde dos prazos, etapas e clientes; clique em qualquer indicador para filtrar a tabela.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="sindicancia-tratar-busca"]',
        title: "Fluxo e Busca Rápida",
        description:
          "Consulte a sequência de etapas, faça busca rápida e limpe os filtros ativos.",
        side: "bottom",
        align: "center",
      },
      {
        element: '[data-tour="sindicancia-tratar-tabela"]',
        title: "Fila de Tratativas",
        description:
          "Filtre direto pelos cabeçalhos e clique no status ou dê duplo clique na linha para tratar.",
        side: "top",
        align: "center",
      },
    ],
  },
};

// Dados fictícios (100% em memória) para demonstrações comerciais do AESIR-2.0.
// Todas as datas são calculadas relativamente a `nowMs` para manter KPIs, gráficos das últimas 24h e listas sempre atuais.

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function makeThumbSvg(bg1, bg2, label, priceTag) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs><rect width="320" height="240" rx="16" fill="url(#g)"/><rect x="22" y="22" width="276" height="196" rx="12" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.2)"/><text x="160" y="112" text-anchor="middle" fill="#ffffff" font-family="Arial,sans-serif" font-size="18" font-weight="bold">${label}</text><text x="160" y="144" text-anchor="middle" fill="rgba(255,255,255,0.85)" font-family="Arial,sans-serif" font-size="14">${priceTag}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const MOCK_CLIENT_INFO = {
  id: "cli_transvanguard_demo",
  nome: "TransVanguard Locação & Logística S.A.",
  corSistema: "#2563eb",
  times: [
    "Gestão de Ativos",
    "Compliance & Risco",
    "Jurídico & Prevenção",
    "Prevenção de Perdas",
  ],
  modulosAtivos: [
    "monitoramentoWebSentimento",
    "monitoramentoWebCargas",
    "monitoramentoWebRedesSociais",
    "monitoramentoWebMarketplace",
  ],
};

export function createInitialWebmonMockState(nowMs = Date.now()) {
  const h = (hoursAgo) => nowMs - Math.round(hoursAgo * HOUR_MS);
  const d = (daysAgo, hourOffset = 0) =>
    nowMs - daysAgo * DAY_MS - hourOffset * HOUR_MS;

  const config = {
    sentimento: {
      cidadesInteresse: [
        "São Paulo - SP",
        "Curitiba - PR",
        "Campinas - SP",
        "Belo Horizonte - MG",
      ],
      keywords: [
        "transvanguard",
        "frota",
        "atraso",
        "logistica",
        "sustentabilidade",
        "expansao",
        "rotaseg",
      ],
      topKeywords: ["transvanguard", "frota", "atraso"],
      query: [
        {
          classificacao: "Reputação Corporativa",
          expressao: "transvanguard AND (sustentabilidade OR expansao)",
        },
        {
          classificacao: "Expansão & Frota",
          expressao: "transvanguard AND frota AND logistica",
        },
        {
          classificacao: "Incidentes Operacionais",
          expressao: "transvanguard AND atraso",
        },
      ],
    },
    cargas: {
      cidadesInteresse: [
        "Campinas - SP",
        "Santos - SP",
        "Curitiba - PR",
        "Goiânia - GO",
      ],
      keywords: [
        "roubo",
        "carga",
        "rodovia",
        "bloqueio",
        "escolta",
        "sinistro",
      ],
      topKeywords: ["roubo", "carga", "rodovia"],
      query: [
        {
          classificacao: "Roubo / Furto de Carga",
          expressao: "roubo AND carga AND rodovia",
        },
        {
          classificacao: "Bloqueio de Rodovia",
          expressao: "bloqueio AND rodovia",
        },
        {
          classificacao: "Prevenção & Escolta",
          expressao: "escolta AND carga",
        },
      ],
    },
    redesSociais: {
      hashtags: [
        "#TransVanguard",
        "#LogisticaBrasil",
        "#EntregaRapida",
        "#SegurancaViaria",
      ],
      keywords: ["entrega", "atendimento", "rastreio", "prazo"],
      perfis: ["transvanguard_oficial", "procon_sp", "reclameaqui"],
    },
    marketplace: {
      facebook: [
        {
          id: "fb_rastreador_sp",
          query: "Módulo Rastreador GPS 4G",
          cidade: "São Paulo",
          uf: "SP",
          location: "saopaulo",
          olxState: "sp",
          minPrice: 120,
          maxPrice: 650,
          enabled: true,
        },
        {
          id: "fb_pneu_cwb",
          query: "Pneu Michelin 295/80",
          cidade: "Curitiba",
          uf: "PR",
          location: "curitiba",
          olxState: "pr",
          minPrice: 900,
          maxPrice: 2800,
          enabled: true,
        },
      ],
      olx: [
        {
          id: "olx_bateria_bh",
          query: "Bateria Estacionária 150Ah",
          cidade: "Belo Horizonte",
          uf: "MG",
          location: "belohorizonte",
          olxState: "mg",
          minPrice: 400,
          maxPrice: 1400,
          enabled: true,
        },
        {
          id: "olx_rastreador_camp",
          query: "Módulo Rastreador GPS 4G",
          cidade: "Campinas",
          uf: "SP",
          location: "campinas",
          olxState: "sp",
          minPrice: null,
          maxPrice: 700,
          enabled: true,
        },
      ],
      mercadolivre: [],
    },
  };

  const itemsByModulo = {
    monitoramentoWebSentimento: [
      {
        id: "sent_01",
        titulo:
          "TransVanguard inaugura centro de distribuição automatizado na região de Campinas",
        resumo:
          "Novo hub logístico amplia em 35% a capacidade de expedição para o interior paulista com frota 100% monitorada.",
        textoCompleto:
          "A TransVanguard Logística & Varejo S.A. inaugurou nesta manhã um novo centro de distribuição em Campinas (SP), com investimento voltado à redução do tempo de trânsito e rastreabilidade integral de ponta a ponta.\n\nSegundo a diretoria de operações, a ampliação da frota elétrica e os sistemas de telemetria integrada fortalecem os compromissos de sustentabilidade e eficiência operacional da companhia no Sudeste.",
        fonte: "Valor Econômico",
        ts: h(1.5),
        sentimento: "POSITIVO",
        uf: "SP",
        cidade: "Campinas",
        cidadeUf: "Campinas - SP",
        classificacao: "Expansão & Frota",
        marcas: ["TransVanguard"],
        palavrasChave: ["transvanguard", "expansao", "frota", "logistica"],
        matchedTerms: ["transvanguard", "expansao", "frota"],
      },
      {
        id: "sent_02",
        titulo:
          "Chuva forte causa retenção na saída da Grande São Paulo e impacta entregas programadas",
        resumo:
          "Operadores logísticos registram atraso pontual de até 2 horas em rotas metropolitanas após alagamentos.",
        textoCompleto:
          "Fortes chuvas registradas nas últimas horas provocaram pontos de retenção em corredores estratégicos da Região Metropolitana de São Paulo.\n\nEquipes da TransVanguard informaram aos clientes corporativos o redirecionamento imediato de rotas para reduzir o atraso nas janelas de entrega previstas para o período da tarde.",
        fonte: "G1",
        ts: h(3.5),
        sentimento: "NEGATIVO",
        uf: "SP",
        cidade: "São Paulo",
        cidadeUf: "São Paulo - SP",
        classificacao: "Incidentes Operacionais",
        marcas: ["TransVanguard"],
        palavrasChave: ["transvanguard", "atraso", "logistica"],
        matchedTerms: ["transvanguard", "atraso"],
      },
      {
        id: "sent_03",
        titulo:
          "Setor de transportes debate metas de descarbonização e renovação de frota no Paraná",
        resumo:
          "Painel em Curitiba reúne lideranças da TransVanguard e RotaSeg sobre indicadores ESG e redução de emissões.",
        textoCompleto:
          "Durante o Fórum Sul de Logística Sustentável realizado em Curitiba, executivos da TransVanguard e da RotaSeg apresentaram dados sobre telemetria preditiva e eletrificação de veículos urbanos.\n\nO encontro destacou avanços mensuráveis na redução de emissões de CO₂ por tonelada transportada.",
        fonte: "Estadão",
        ts: h(6),
        sentimento: "POSITIVO",
        uf: "PR",
        cidade: "Curitiba",
        cidadeUf: "Curitiba - PR",
        classificacao: "Reputação Corporativa",
        marcas: ["TransVanguard", "RotaSeg"],
        palavrasChave: ["transvanguard", "sustentabilidade", "frota"],
        matchedTerms: ["transvanguard", "sustentabilidade", "frota"],
      },
      {
        id: "sent_04",
        titulo:
          "Análise setorial aponta estabilidade no frete rodoviário no primeiro trimestre",
        resumo:
          "Levantamento cita empresas de grande porte, incluindo TransVanguard e RotaSeg, em comparativo de custos.",
        textoCompleto:
          "Estudo divulgado por consultoria especializada mostra estabilidade nas tarifas de frete fracionado entre São Paulo, Minas Gerais e Paraná, equilibrando custos operacionais e manutenção de frota.",
        fonte: "Folha de S.Paulo",
        ts: h(11),
        sentimento: "NEUTRO",
        uf: "MG",
        cidade: "Belo Horizonte",
        cidadeUf: "Belo Horizonte - MG",
        classificacao: "Reputação Corporativa",
        marcas: ["TransVanguard", "RotaSeg"],
        palavrasChave: ["logistica", "frota"],
        matchedTerms: ["transvanguard", "frota"],
      },
      {
        id: "sent_05",
        titulo:
          "TransVanguard recebe prêmio nacional por índice de entregas no prazo no varejo",
        resumo:
          "Certificação reconhece desempenho de 98,6% de SLA cumprido em operações dedicadas em São Paulo.",
        textoCompleto:
          "Pelo segundo ano consecutivo, a TransVanguard figurou entre as transportadoras mais bem avaliadas pelos embarcadores de grande varejo, alcançando 98,6% de pontualidade nas rotas auditadas.",
        fonte: "UOL",
        ts: d(1, 2),
        sentimento: "POSITIVO",
        uf: "SP",
        cidade: "São Paulo",
        cidadeUf: "São Paulo - SP",
        classificacao: "Reputação Corporativa",
        marcas: ["TransVanguard"],
        palavrasChave: ["transvanguard", "logistica", "expansao"],
        matchedTerms: ["transvanguard"],
      },
      {
        id: "sent_06",
        titulo:
          "Consumidores relatam atraso em encomendas após paralisação parcial de terminal em MG",
        resumo:
          "Manifestação em acesso viário de Belo Horizonte afetou janelas matinais de distribuição.",
        textoCompleto:
          "Uma paralisação temporária na via de acesso a um polo industrial em Contagem e Belo Horizonte causou atraso na saída de caminhões durante a manhã, normalizada após atuação das autoridades locais.",
        fonte: "Correio Braziliense",
        ts: d(1, 8),
        sentimento: "NEGATIVO",
        uf: "MG",
        cidade: "Belo Horizonte",
        cidadeUf: "Belo Horizonte - MG",
        classificacao: "Incidentes Operacionais",
        marcas: ["TransVanguard"],
        palavrasChave: ["atraso", "transvanguard"],
        matchedTerms: ["atraso", "transvanguard"],
      },
      {
        id: "sent_07",
        titulo:
          "RotaSeg e TransVanguard ampliam parceria para monitoramento inteligente de frota",
        resumo:
          "Acordo prevê sensores de temperatura e travas remotas em 420 novos semirreboques.",
        textoCompleto:
          "A ampliação da frota equipada com dispositivos conectados permitirá rastreamento em tempo real e alertas preditivos de desvio de rota entre Curitiba, Campinas e São Paulo.",
        fonte: "Valor Econômico",
        ts: d(2, 4),
        sentimento: "POSITIVO",
        uf: "PR",
        cidade: "Curitiba",
        cidadeUf: "Curitiba - PR",
        classificacao: "Expansão & Frota",
        marcas: ["TransVanguard", "RotaSeg"],
        palavrasChave: ["transvanguard", "frota", "rotaseg"],
        matchedTerms: ["transvanguard", "frota"],
      },
      {
        id: "sent_08",
        titulo:
          "Relatório compara prazos de entrega entre grandes transportadoras no Sudeste",
        resumo:
          "Comparativo técnico avalia malha viária entre Campinas e Belo Horizonte sem mudanças bruscas no ranking.",
        textoCompleto:
          "O boletim mensal de desempenho logístico manteve TransVanguard e RotaSeg em posições próximas nas rotas interestaduais entre São Paulo e Minas Gerais.",
        fonte: "UOL",
        ts: d(3, 3),
        sentimento: "NEUTRO",
        uf: "SP",
        cidade: "Campinas",
        cidadeUf: "Campinas - SP",
        classificacao: "Reputação Corporativa",
        marcas: ["TransVanguard", "RotaSeg"],
        palavrasChave: ["logistica", "frota"],
        matchedTerms: ["frota"],
      },
      {
        id: "sent_09",
        titulo:
          "Programa de sustentabilidade da TransVanguard reduz consumo de diesel em 14%",
        resumo:
          "Uso de telemetria e treinamento de condução econômica traz ganho ambiental e redução de custos.",
        textoCompleto:
          "Com foco em sustentabilidade e controle operacional, o programa de eficiência energética implantado na frota pesada da TransVanguard superou a meta anual prevista.",
        fonte: "Estadão",
        ts: d(4, 5),
        sentimento: "POSITIVO",
        uf: "SP",
        cidade: "São Paulo",
        cidadeUf: "São Paulo - SP",
        classificacao: "Reputação Corporativa",
        marcas: ["TransVanguard"],
        palavrasChave: ["transvanguard", "sustentabilidade", "frota"],
        matchedTerms: ["transvanguard", "frota"],
      },
      {
        id: "sent_10",
        titulo:
          "Sistema de agendamento em docas passa por manutenção e gera atraso pontual em Curitiba",
        resumo:
          "Atualização programada durante a madrugada estendeu o tempo de espera em 40 minutos.",
        textoCompleto:
          "Uma janela de manutenção extraordinária no portal de agendamento ocasionou fila temporária no pátio de Curitiba, com normalização completa ainda antes do meio-dia.",
        fonte: "G1",
        ts: d(5, 2),
        sentimento: "NEGATIVO",
        uf: "PR",
        cidade: "Curitiba",
        cidadeUf: "Curitiba - PR",
        classificacao: "Incidentes Operacionais",
        marcas: ["TransVanguard"],
        palavrasChave: ["atraso", "transvanguard"],
        matchedTerms: ["atraso", "transvanguard"],
      },
      {
        id: "sent_11",
        titulo:
          "TransVanguard anuncia contratação de 180 motoristas e operadores em Minas Gerais",
        resumo:
          "Expansão acompanha novo contrato de distribuição farmacêutica a partir de Belo Horizonte.",
        textoCompleto:
          "As novas vagas reforçam a operação climatizada da companhia em Minas Gerais, com foco em entregas de alta criticidade.",
        fonte: "Folha de S.Paulo",
        ts: d(6, 1),
        sentimento: "POSITIVO",
        uf: "MG",
        cidade: "Belo Horizonte",
        cidadeUf: "Belo Horizonte - MG",
        classificacao: "Expansão & Frota",
        marcas: ["TransVanguard"],
        palavrasChave: ["transvanguard", "expansao", "frota"],
        matchedTerms: ["transvanguard", "frota"],
      },
      {
        id: "sent_12",
        titulo:
          "Entidades do setor avaliam impacto de pedágios eletrônicos na logística paulista",
        resumo:
          "Operadores como TransVanguard acompanham fase de testes do sistema free flow em rodovias.",
        textoCompleto:
          "Empresas de transporte acompanham a implantação de pórticos eletrônicos para mensurar ganhos de fluidez e simplificação de cobrança.",
        fonte: "Valor Econômico",
        ts: d(10, 4),
        sentimento: "NEUTRO",
        uf: "SP",
        cidade: "São Paulo",
        cidadeUf: "São Paulo - SP",
        classificacao: "Expansão & Frota",
        marcas: ["TransVanguard"],
        palavrasChave: ["logistica", "frota"],
        matchedTerms: ["transvanguard", "frota"],
      },
    ],

    monitoramentoWebCargas: [
      {
        id: "carga_01",
        titulo:
          "PRF recupera carreta com carga de eletrônicos após alerta de desvio na Anhanguera",
        resumo:
          "Ação integrada em Campinas bloqueou tentativa de roubo e garantiu integridade integral da carga.",
        textoCompleto:
          "Policiais rodoviários federais interceptaram um conjunto transportador na altura do km 98 da Rodovia Anhanguera, em Campinas (SP), após acionamento da central de monitoramento.\n\nA carga avaliada em R$ 1,8 milhão foi preservada e escoltada até o posto fiscal.",
        fonte: "PRF Notícias",
        ts: h(2),
        sentimento: "POSITIVO",
        uf: "SP",
        cidade: "Campinas",
        cidadeUf: "Campinas - SP",
        classificacao: "Prevenção & Escolta",
        marcas: ["TransVanguard"],
        palavrasChave: ["carga", "rodovia", "escolta", "roubo"],
        matchedTerms: ["carga", "rodovia", "roubo"],
      },
      {
        id: "carga_02",
        titulo:
          "Tentativa de roubo de carga provoca interdição parcial na BR-116 próximo a Curitiba",
        resumo:
          "Ocorrência registrada na madrugada mobilizou equipes táticas e gerou lentidão de 4 km na rodovia.",
        textoCompleto:
          "Uma tentativa de abordagem a veículo pesado na BR-116 mobilizou forças de segurança e escolta armada na região metropolitana de Curitiba.\n\nNinguém se feriu, e o tráfego foi liberado após perícia preventiva.",
        fonte: "Estradas",
        ts: h(5),
        sentimento: "NEGATIVO",
        uf: "PR",
        cidade: "Curitiba",
        cidadeUf: "Curitiba - PR",
        classificacao: "Roubo / Furto de Carga",
        marcas: ["RotaSeg"],
        palavrasChave: ["roubo", "carga", "rodovia"],
        matchedTerms: ["roubo", "carga", "rodovia"],
      },
      {
        id: "carga_03",
        titulo:
          "Queda de barreira provoca bloqueio na descida da serra rumo ao Porto de Santos",
        resumo:
          "Concessionária orienta motoristas a reprogramar janelas de descarga portuária nas próximas horas.",
        textoCompleto:
          "O bloqueio preventivo na pista sul da Rodovia Anchieta alterou o fluxo de caminhões com destino aos terminais de Santos. Equipes trabalham na limpeza da via.",
        fonte: "G1",
        ts: h(9),
        sentimento: "NEGATIVO",
        uf: "SP",
        cidade: "Santos",
        cidadeUf: "Santos - SP",
        classificacao: "Bloqueio de Rodovia",
        marcas: ["TransVanguard"],
        palavrasChave: ["bloqueio", "rodovia", "carga"],
        matchedTerms: ["rodovia", "carga"],
      },
      {
        id: "carga_04",
        titulo:
          "Operação de escolta preventiva reduz em 42% sinistros de carga no eixo GO-SP",
        resumo:
          "Relatório trimestral divulgado em Goiânia destaca uso de inteligência preditiva em corredores críticos.",
        textoCompleto:
          "Dados consolidados apontam queda expressiva nos índices de sinistro e roubo de carga após adoção de pontos de parada homologados e escolta inteligente.",
        fonte: "Carga Pesada",
        ts: d(1, 3),
        sentimento: "POSITIVO",
        uf: "GO",
        cidade: "Goiânia",
        cidadeUf: "Goiânia - GO",
        classificacao: "Prevenção & Escolta",
        marcas: ["TransVanguard"],
        palavrasChave: ["escolta", "carga", "sinistro", "roubo"],
        matchedTerms: ["carga", "roubo"],
      },
      {
        id: "carga_05",
        titulo:
          "Fiscalização de rotina em rodovia de Campinas verifica lacres e documentação de cargas",
        resumo:
          "Blitz educativa ocorreu sem retenções relevantes e reforçou protocolos de segurança viária.",
        textoCompleto:
          "Agentes realizaram inspeção de rotina em veículos de transporte de cargas fracionadas na região de Campinas.",
        fonte: "Diário do Transporte",
        ts: d(2, 6),
        sentimento: "NEUTRO",
        uf: "SP",
        cidade: "Campinas",
        cidadeUf: "Campinas - SP",
        classificacao: "Prevenção & Escolta",
        marcas: ["TransVanguard"],
        palavrasChave: ["carga", "rodovia"],
        matchedTerms: ["carga", "rodovia"],
      },
      {
        id: "carga_06",
        titulo:
          "Quadrilha especializada em roubo de carga é desarticulada na região metropolitana de Curitiba",
        resumo:
          "Investigação conjunta recuperou mercadorias e bloqueou receptores em galpão clandestino.",
        textoCompleto:
          "A operação apreendeu bloqueadores de sinal (jammers) e devolveu lotes de carga aos embarcadores afetados.",
        fonte: "PRF Notícias",
        ts: d(4, 2),
        sentimento: "POSITIVO",
        uf: "PR",
        cidade: "Curitiba",
        cidadeUf: "Curitiba - PR",
        classificacao: "Roubo / Furto de Carga",
        marcas: ["TransVanguard", "RotaSeg"],
        palavrasChave: ["roubo", "carga"],
        matchedTerms: ["roubo", "carga"],
      },
    ],

    monitoramentoWebRedesSociais: [
      {
        id: "social_01",
        titulo:
          "@transvanguard_oficial: Chegamos a 99% de rastreio em tempo real nas entregas do Sudeste! #EntregaRapida #TransVanguard",
        resumo:
          "Publicação oficial apresenta painel de acompanhamento em tempo real e recebe forte engajamento positivo.",
        textoCompleto:
          "Post oficial no Instagram destacando o novo recurso de acompanhamento do pedido com atualizações instantâneas para clientes corporativos e destinatários finais. #TransVanguard #LogisticaBrasil #EntregaRapida",
        fonte: "Instagram",
        ts: h(1),
        sentimento: "POSITIVO",
        uf: "SP",
        cidade: "São Paulo",
        cidadeUf: "São Paulo - SP",
        classificacao: "Engajamento de Marca",
        marcas: ["TransVanguard"],
        perfis: ["transvanguard_oficial"],
        hashtags: ["#TransVanguard", "#EntregaRapida", "#LogisticaBrasil"],
        palavrasChave: ["rastreio", "entrega"],
        matchedTerms: ["transvanguard_oficial", "#TransVanguard", "entrega"],
      },
      {
        id: "social_02",
        titulo:
          "Menção no X direcionada a @reclameaqui questiona atualização do rastreio em pedido de MG",
        resumo:
          "Usuário relata demora na atualização de status e solicita suporte no atendimento digital.",
        textoCompleto:
          "Consumidor marcou @reclameaqui e @transvanguard_oficial pedindo retorno sobre previsão de entrega em Belo Horizonte.",
        fonte: "X (Twitter)",
        ts: h(4),
        sentimento: "NEGATIVO",
        uf: "MG",
        cidade: "Belo Horizonte",
        cidadeUf: "Belo Horizonte - MG",
        classificacao: "SAC & Reclamações",
        marcas: ["TransVanguard"],
        perfis: ["reclameaqui", "transvanguard_oficial"],
        hashtags: ["#TransVanguard"],
        palavrasChave: ["rastreio", "atendimento", "entrega"],
        matchedTerms: ["reclameaqui", "rastreio", "atendimento"],
      },
      {
        id: "social_03",
        titulo:
          "@procon_sp publica guia de direitos do consumidor sobre prazos de entrega no e-commerce",
        resumo:
          "Conteúdo informativo aborda transparência no rastreamento e canais de atendimento.",
        textoCompleto:
          "Cartilha educativa publicada pelo @procon_sp orientando lojas e transportadoras sobre comunicação clara de prazos e devoluções.",
        fonte: "Instagram",
        ts: h(10),
        sentimento: "NEUTRO",
        uf: "SP",
        cidade: "São Paulo",
        cidadeUf: "São Paulo - SP",
        classificacao: "Regulatório & Consumo",
        marcas: [],
        perfis: ["procon_sp"],
        hashtags: ["#LogisticaBrasil"],
        palavrasChave: ["entrega", "prazo", "atendimento"],
        matchedTerms: ["procon_sp", "entrega"],
      },
      {
        id: "social_04",
        titulo:
          "Cliente elogia atendimento ágil da @transvanguard_oficial em entrega antes do prazo em Curitiba",
        resumo:
          "Postagem no LinkedIn destaca cuidado no manuseio de equipamentos hospitalares.",
        textoCompleto:
          "Diretor de suprimentos compartilhou elogio público à equipe da TransVanguard pelo cumprimento antecipado de entrega crítica em Curitiba. #TransVanguard #EntregaRapida",
        fonte: "LinkedIn",
        ts: d(2, 3),
        sentimento: "POSITIVO",
        uf: "PR",
        cidade: "Curitiba",
        cidadeUf: "Curitiba - PR",
        classificacao: "Engajamento de Marca",
        marcas: ["TransVanguard"],
        perfis: ["transvanguard_oficial"],
        hashtags: ["#TransVanguard", "#EntregaRapida"],
        palavrasChave: ["atendimento", "entrega", "prazo"],
        matchedTerms: ["transvanguard_oficial", "entrega", "atendimento"],
      },
      {
        id: "social_05",
        titulo:
          "Campanha #SegurancaViaria atinge 45 mil visualizações com dicas de direção defensiva",
        resumo:
          "Série de vídeos curtos no TikTok e Facebook mostra rotina de inspeção preventiva da frota.",
        textoCompleto:
          "Conteúdo educativo produzido pela equipe interna destaca checklist de segurança antes de cada viagem. #SegurancaViaria #LogisticaBrasil",
        fonte: "Facebook",
        ts: d(3, 5),
        sentimento: "POSITIVO",
        uf: "SP",
        cidade: "Campinas",
        cidadeUf: "Campinas - SP",
        classificacao: "Engajamento de Marca",
        marcas: ["TransVanguard"],
        perfis: ["transvanguard_oficial"],
        hashtags: ["#SegurancaViaria", "#LogisticaBrasil"],
        palavrasChave: ["entrega"],
        matchedTerms: ["#SegurancaViaria", "#LogisticaBrasil"],
      },
    ],

    monitoramentoWebMarketplace: [
      {
        id: "mkt_01",
        titulo:
          "Módulo Rastreador GPS 4G veicular homologado Anatel — lote seminovo",
        resumo:
          "Anúncio detectado com preço muito abaixo da média de mercado, sinalizando necessidade de verificação de procedência.",
        textoCompleto:
          "Vendedor anuncia 8 unidades de Módulo Rastreador GPS 4G sem nota fiscal detalhada, com redução de preço recente de R$ 480,00 para R$ 290,00 na Zona Leste de São Paulo.",
        fonte: "Facebook Marketplace",
        ts: h(2),
        sentimento: "NEGATIVO",
        uf: "SP",
        cidade: "São Paulo",
        cidadeUf: "São Paulo - SP",
        marketplaceLocation: "Zona Leste, São Paulo - SP",
        classificacao: "Módulo Rastreador GPS 4G",
        pesquisa: "Módulo Rastreador GPS 4G",
        price: 290,
        previousPrice: 480,
        priceDropped: true,
        currency: "BRL",
        imageUrl: makeThumbSvg("#1e3a8a", "#3b82f6", "Rastreador GPS 4G", "R$ 290,00"),
        palavrasChave: ["Módulo Rastreador GPS 4G"],
        matchedTerms: ["Módulo Rastreador GPS 4G"],
      },
      {
        id: "mkt_02",
        titulo:
          "Pneu Michelin 295/80 R22.5 X Multi Z novo com nota fiscal",
        resumo:
          "Revenda autorizada ofertando unidade dentro da faixa regular de preço na região de Curitiba.",
        textoCompleto:
          "Anúncio comercial com emissão de nota fiscal eletrônica e retirada em loja física na Cidade Industrial de Curitiba.",
        fonte: "Facebook Marketplace",
        ts: h(5),
        sentimento: "POSITIVO",
        uf: "PR",
        cidade: "Curitiba",
        cidadeUf: "Curitiba - PR",
        marketplaceLocation: "CIC, Curitiba - PR",
        classificacao: "Pneu Michelin 295/80",
        pesquisa: "Pneu Michelin 295/80",
        price: 2390,
        previousPrice: null,
        priceDropped: false,
        currency: "BRL",
        imageUrl: makeThumbSvg("#312e81", "#6366f1", "Pneu 295/80 R22.5", "R$ 2.390,00"),
        palavrasChave: ["Pneu Michelin 295/80"],
        matchedTerms: ["Pneu Michelin 295/80"],
      },
      {
        id: "mkt_03",
        titulo:
          "Bateria Estacionária 150Ah Freedom retirada de torre — venda rápida",
        resumo:
          "Anúncio na OLX com redução brusca de valor e retirada imediata em Belo Horizonte.",
        textoCompleto:
          "Item anunciado sem comprovação de origem e com queda de preço de R$ 920,00 para R$ 540,00. Recomendado envio para análise de inteligência patrimonial.",
        fonte: "OLX",
        ts: h(8),
        sentimento: "NEGATIVO",
        uf: "MG",
        cidade: "Belo Horizonte",
        cidadeUf: "Belo Horizonte - MG",
        marketplaceLocation: "Contagem / Belo Horizonte - MG",
        classificacao: "Bateria Estacionária 150Ah",
        pesquisa: "Bateria Estacionária 150Ah",
        price: 540,
        previousPrice: 920,
        priceDropped: true,
        currency: "BRL",
        imageUrl: makeThumbSvg("#581c87", "#9333ea", "Bateria 150Ah", "R$ 540,00"),
        palavrasChave: ["Bateria Estacionária 150Ah"],
        matchedTerms: ["Bateria Estacionária 150Ah"],
      },
      {
        id: "mkt_04",
        titulo:
          "Módulo Rastreador GPS 4G completo com chicote e antena externa",
        resumo:
          "Oferta de distribuidor regional com preço dentro da faixa monitorada em Campinas.",
        textoCompleto:
          "Kit novo lacrado para instalação em caminhões leves e utilitários, garantia de 12 meses.",
        fonte: "OLX",
        ts: d(1, 5),
        sentimento: "NEUTRO",
        uf: "SP",
        cidade: "Campinas",
        cidadeUf: "Campinas - SP",
        marketplaceLocation: "Centro, Campinas - SP",
        classificacao: "Módulo Rastreador GPS 4G",
        pesquisa: "Módulo Rastreador GPS 4G",
        price: 460,
        previousPrice: null,
        priceDropped: false,
        currency: "BRL",
        imageUrl: makeThumbSvg("#0f766e", "#14b8a6", "Kit Rastreador 4G", "R$ 460,00"),
        palavrasChave: ["Módulo Rastreador GPS 4G"],
        matchedTerms: ["Módulo Rastreador GPS 4G"],
      },
      {
        id: "mkt_05",
        titulo:
          "Par de Pneus Michelin 295/80 recapados em ótimo estado",
        resumo:
          "Anúncio regional monitorado com redução de preço nos últimos dias.",
        textoCompleto:
          "Vendedor particular oferecendo par de pneus recapados para caminhão toco/truck em Curitiba.",
        fonte: "Facebook Marketplace",
        ts: d(3, 2),
        sentimento: "NEUTRO",
        uf: "PR",
        cidade: "Curitiba",
        cidadeUf: "Curitiba - PR",
        marketplaceLocation: "Boqueirão, Curitiba - PR",
        classificacao: "Pneu Michelin 295/80",
        pesquisa: "Pneu Michelin 295/80",
        price: 1650,
        previousPrice: 1900,
        priceDropped: true,
        currency: "BRL",
        imageUrl: makeThumbSvg("#334155", "#64748b", "Par Pneus 295/80", "R$ 1.650,00"),
        palavrasChave: ["Pneu Michelin 295/80"],
        matchedTerms: ["Pneu Michelin 295/80"],
      },
    ],
  };

  return {
    cliente: MOCK_CLIENT_INFO,
    config,
    itemsByModulo,
  };
}

export function createExtraSimulatedFeedItem(moduloId, seq = 1, nowMs = Date.now()) {
  if (moduloId === "monitoramentoWebCargas") {
    return {
      id: `sim_carga_${seq}_${nowMs}`,
      titulo: `[Ao Vivo #${seq}] Alerta preventivo: bloqueio parcial na Rodovia Fernão Dias sentido SP`,
      resumo:
        "Monitoramento captou aviso em tempo real sobre bloqueio no km 64; rotas com carga monitorada foram notificadas.",
      textoCompleto:
        "Notificação capturada em tempo real pelos robôs do Webmonitoramento.\n\nA concessionária informou redução de faixa na altura de Mairiporã/Campinas. A central de risco pode acionar desvios imediatos para evitar paradas em áreas críticas.",
      fonte: "Estradas",
      ts: nowMs,
      sentimento: "NEGATIVO",
      uf: "SP",
      cidade: "Campinas",
      cidadeUf: "Campinas - SP",
      classificacao: "Bloqueio de Rodovia",
      marcas: ["TransVanguard"],
      palavrasChave: ["bloqueio", "rodovia", "carga"],
      matchedTerms: ["rodovia", "carga"],
    };
  }

  if (moduloId === "monitoramentoWebRedesSociais") {
    return {
      id: `sim_social_${seq}_${nowMs}`,
      titulo: `[Ao Vivo #${seq}] @transvanguard_oficial entra nos tópicos locais após ação de #EntregaRapida`,
      resumo:
        "Nova publicação em rede social capturada instantaneamente pelo stream ao vivo.",
      textoCompleto:
        "Clientes compartilharam fotos do recebimento expresso em São Paulo marcando @transvanguard_oficial e #EntregaRapida.",
      fonte: "Instagram",
      ts: nowMs,
      sentimento: "POSITIVO",
      uf: "SP",
      cidade: "São Paulo",
      cidadeUf: "São Paulo - SP",
      classificacao: "Engajamento de Marca",
      marcas: ["TransVanguard"],
      perfis: ["transvanguard_oficial"],
      hashtags: ["#TransVanguard", "#EntregaRapida"],
      palavrasChave: ["entrega", "rastreio"],
      matchedTerms: ["transvanguard_oficial", "#TransVanguard"],
    };
  }

  if (moduloId === "monitoramentoWebMarketplace") {
    return {
      id: `sim_mkt_${seq}_${nowMs}`,
      titulo: `[Ao Vivo #${seq}] Novo anúncio suspeito: Módulo Rastreador GPS 4G sem caixa — R$ 199`,
      resumo:
        "Anúncio recém-publicado detectado com preço muito abaixo da faixa configurada na região de São Paulo.",
      textoCompleto:
        "Captação automática detectou novo anúncio na OLX em São Paulo com valor 55% abaixo da média histórica monitorada.",
      fonte: "OLX",
      ts: nowMs,
      sentimento: "NEGATIVO",
      uf: "SP",
      cidade: "São Paulo",
      cidadeUf: "São Paulo - SP",
      marketplaceLocation: "Santo Amaro, São Paulo - SP",
      classificacao: "Módulo Rastreador GPS 4G",
      pesquisa: "Módulo Rastreador GPS 4G",
      price: 199,
      previousPrice: 350,
      priceDropped: true,
      currency: "BRL",
      imageUrl: makeThumbSvg("#7f1d1d", "#dc2626", "Alerta GPS 4G", "R$ 199,00"),
      palavrasChave: ["Módulo Rastreador GPS 4G"],
      matchedTerms: ["Módulo Rastreador GPS 4G"],
    };
  }

  return {
    id: `sim_sent_${seq}_${nowMs}`,
    titulo: `[Ao Vivo #${seq}] TransVanguard amplia frota conectada com sensores inteligentes em Curitiba`,
    resumo:
      "Matéria recém-publicada detectada pelo stream SSE com classificação automática de sentimento positivo.",
    textoCompleto:
      "Portal de negócios publicou nota destacando a entrada em operação de 45 novos caminhões equipados com telemetria embarcada em Curitiba (PR).",
    fonte: "Valor Econômico",
    ts: nowMs,
    sentimento: "POSITIVO",
    uf: "PR",
    cidade: "Curitiba",
    cidadeUf: "Curitiba - PR",
    classificacao: "Expansão & Frota",
    marcas: ["TransVanguard"],
    palavrasChave: ["transvanguard", "frota", "expansao"],
    matchedTerms: ["transvanguard", "frota"],
  };
}

// ============================================================================
// Modelos de Tickets alinhados aos serviços da base Odeen (Portal do Cliente)
// ============================================================================

export const MOCK_SOLICITACOES_MODELOS = [
  {
    id: "mod_recuperacao_ativos",
    nome: "Recuperação de Ativos Diversos",
    descricao:
      "Localização e recuperação de equipamentos, máquinas e ativos em casos de apropriação indébita, inadimplência contratual ou risco de furto/desvio.",
    sla: 24,
    uenNome: "Recuperação de Ativos",
    diretoriaNome: "DIPS • Operações & Inteligência",
    timesPermitidos: [
      "Gestão de Ativos",
      "Jurídico & Prevenção",
      "Prevenção de Perdas",
    ],
    resources: {
      estadoCidade: true,
      mapaInterativo: true,
      yggdrasil: true,
      checklistInicial: true,
    },
    perguntas: [
      {
        titulo:
          "Cenário da ocorrência (Apropriação indébita, Inadimplência ou Risco de furto)",
        tipoResposta: "texto_curto",
        obrigatorio: true,
      },
      {
        titulo:
          "Equipamento / ativo e identificação (Nº de série, patrimônio ou chassi)",
        tipoResposta: "texto_curto",
        obrigatorio: true,
      },
      {
        titulo: "Locatário / possuidor (Nome ou Razão Social e CPF/CNPJ)",
        tipoResposta: "texto_curto",
        obrigatorio: true,
      },
      {
        titulo: "Último endereço conhecido e histórico contratual",
        tipoResposta: "texto_longo",
        obrigatorio: true,
      },
      {
        titulo: "Data de vencimento ou limite de devolução",
        tipoResposta: "data",
        obrigatorio: false,
      },
      {
        titulo: "Link do contrato, nota fiscal ou telemetria (opcional)",
        tipoResposta: "link",
        obrigatorio: false,
      },
    ],
    tiposConclusao: [
      "Equipamento recuperado e devolvido",
      "Acordo de regularização / devolução formalizado",
      "Boletim de ocorrência lavrado em campo",
      "Diligência encerrada sem localização",
    ],
    trilhaStatus: {
      ativa: true,
      etapas: [
        {
          id: "etapa_pendente",
          ordem: 1,
          inicial: true,
          pulavel: false,
          opcoes: [
            {
              id: "pendente",
              nome: "Pendente",
              statusMacro: "pendente",
              cor: "amber",
              exigeTipoConclusao: false,
            },
          ],
        },
        {
          id: "etapa_2_analise",
          ordem: 2,
          inicial: false,
          pulavel: false,
          opcoes: [
            {
              id: "opt_analise",
              nome: "Análise & Levantamento",
              statusMacro: "em andamento",
              cor: "blue",
              exigeTipoConclusao: false,
            },
          ],
        },
        {
          id: "etapa_3_execucao",
          ordem: 3,
          inicial: false,
          pulavel: true,
          opcoes: [
            {
              id: "opt_campo",
              nome: "Diligência em Campo",
              statusMacro: "em andamento",
              cor: "indigo",
              exigeTipoConclusao: false,
            },
            {
              id: "opt_mediacao",
              nome: "Mediação & Notificação",
              statusMacro: "em andamento",
              cor: "purple",
              exigeTipoConclusao: false,
            },
          ],
        },
        {
          id: "etapa_4_concluido",
          ordem: 4,
          inicial: false,
          pulavel: false,
          opcoes: [
            {
              id: "opt_concluido",
              nome: "Concluído",
              statusMacro: "concluído",
              cor: "emerald",
              exigeTipoConclusao: true,
            },
          ],
        },
      ],
    },
  },
  {
    id: "mod_background_check",
    nome: "Background Check (Pessoa / Empresa)",
    descricao:
      "Análise crítica de dados cadastrais, financeiros, societários, trabalhistas, processos e presença digital (OSINT) de pessoa física ou empresa.",
    sla: 8,
    uenNome: "Background Check ",
    diretoriaNome: "DIPS • Inteligência",
    timesPermitidos: [
      "Compliance & Risco",
      "Gestão de Ativos",
      "Jurídico & Prevenção",
    ],
    resources: {
      estadoCidade: true,
      mapaInterativo: false,
      yggdrasil: true,
      checklistInicial: false,
    },
    perguntas: [
      {
        titulo: "Perfil avaliado (Pessoa Física ou Empresa)",
        tipoResposta: "texto_curto",
        obrigatorio: true,
      },
      {
        titulo: "Nome completo ou Razão Social",
        tipoResposta: "texto_curto",
        obrigatorio: true,
      },
      {
        titulo: "Documento (CPF ou CNPJ)",
        tipoResposta: "texto_curto",
        obrigatorio: true,
      },
      {
        titulo: "Finalidade da análise crítica e pontos de atenção",
        tipoResposta: "texto_longo",
        obrigatorio: true,
      },
      {
        titulo: "Prazo desejado para parecer",
        tipoResposta: "data",
        obrigatorio: false,
      },
    ],
    tiposConclusao: [
      "Aprovado sem apontamentos críticos",
      "Aprovado com ressalvas",
      "Não recomendado (Risco identificado)",
    ],
    trilhaStatus: {
      ativa: true,
      etapas: [
        {
          id: "bgc_pendente",
          ordem: 1,
          inicial: true,
          pulavel: false,
          opcoes: [
            {
              id: "pendente",
              nome: "Pendente",
              statusMacro: "pendente",
              cor: "amber",
              exigeTipoConclusao: false,
            },
          ],
        },
        {
          id: "bgc_coleta",
          ordem: 2,
          inicial: false,
          pulavel: false,
          opcoes: [
            {
              id: "opt_coleta",
              nome: "Coleta & Cruzamento",
              statusMacro: "em andamento",
              cor: "blue",
              exigeTipoConclusao: false,
            },
          ],
        },
        {
          id: "bgc_analise",
          ordem: 3,
          inicial: false,
          pulavel: false,
          opcoes: [
            {
              id: "opt_analise_critica",
              nome: "Análise Crítica & OSINT",
              statusMacro: "em andamento",
              cor: "purple",
              exigeTipoConclusao: false,
            },
          ],
        },
        {
          id: "bgc_concluido",
          ordem: 4,
          inicial: false,
          pulavel: false,
          opcoes: [
            {
              id: "opt_bgc_concluido",
              nome: "Relatório Entregue",
              statusMacro: "concluído",
              cor: "emerald",
              exigeTipoConclusao: true,
            },
          ],
        },
      ],
    },
  },
  {
    id: "mod_levantamento_info",
    nome: "Levantamento de Informações (Pessoa / Empresa)",
    descricao:
      "Levantamento investigativo para identificação de endereços atuais, telefones, quadro societário, bens e vínculos de pessoa física ou jurídica.",
    sla: 12,
    uenNome: "Inteligência Investigativa",
    diretoriaNome: "DIPS • Inteligência",
    timesPermitidos: [
      "Gestão de Ativos",
      "Compliance & Risco",
      "Jurídico & Prevenção",
      "Prevenção de Perdas",
    ],
    resources: {
      estadoCidade: true,
      mapaInterativo: true,
      yggdrasil: true,
      checklistInicial: false,
    },
    perguntas: [
      {
        titulo: "Alvo do levantamento (Nome ou Razão Social)",
        tipoResposta: "texto_curto",
        obrigatorio: true,
      },
      {
        titulo: "CPF ou CNPJ do alvo",
        tipoResposta: "texto_curto",
        obrigatorio: true,
      },
      {
        titulo: "Objetivo do levantamento e dados iniciais conhecidos",
        tipoResposta: "texto_longo",
        obrigatorio: true,
      },
      {
        titulo: "Link de perfil, site ou processo (opcional)",
        tipoResposta: "link",
        obrigatorio: false,
      },
    ],
    tiposConclusao: [
      "Dossiê cadastral e vínculos entregue",
      "Endereço atualizado e contatos confirmados",
      "Levantamento encerrado sem novos vínculos",
    ],
    trilhaStatus: {
      ativa: true,
      etapas: [
        {
          id: "lev_pendente",
          ordem: 1,
          inicial: true,
          pulavel: false,
          opcoes: [
            {
              id: "pendente",
              nome: "Pendente",
              statusMacro: "pendente",
              cor: "amber",
              exigeTipoConclusao: false,
            },
          ],
        },
        {
          id: "lev_pesquisa",
          ordem: 2,
          inicial: false,
          pulavel: false,
          opcoes: [
            {
              id: "opt_pesquisa",
              nome: "Levantamento & Vínculos",
              statusMacro: "em andamento",
              cor: "blue",
              exigeTipoConclusao: false,
            },
          ],
        },
        {
          id: "lev_concluido",
          ordem: 3,
          inicial: false,
          pulavel: false,
          opcoes: [
            {
              id: "opt_lev_concluido",
              nome: "Concluído",
              statusMacro: "concluído",
              cor: "emerald",
              exigeTipoConclusao: true,
            },
          ],
        },
      ],
    },
  },
  {
    id: "mod_levantamento_bo_criminal",
    nome: "Levantamento de B.O.s e Criminais",
    descricao:
      "Pesquisa especializada de boletins de ocorrência (B.O.s), inquéritos policiais e processos criminais envolvendo pessoa física ou empresa.",
    sla: 12,
    uenNome: "Inteligência Investigativa",
    diretoriaNome: "DIPS • Inteligência",
    timesPermitidos: [
      "Compliance & Risco",
      "Jurídico & Prevenção",
      "Prevenção de Perdas",
    ],
    resources: {
      estadoCidade: true,
      mapaInterativo: false,
      yggdrasil: false,
      checklistInicial: true,
    },
    perguntas: [
      {
        titulo: "Nome completo ou Razão Social pesquisada",
        tipoResposta: "texto_curto",
        obrigatorio: true,
      },
      {
        titulo: "CPF / CNPJ (e RG ou Data de nascimento se PF)",
        tipoResposta: "texto_curto",
        obrigatorio: true,
      },
      {
        titulo:
          "Foco da consulta (Boletins de Ocorrência, Processos Criminais ou ambos) e contexto",
        tipoResposta: "texto_longo",
        obrigatorio: true,
      },
      {
        titulo: "Data de referência do fato (opcional)",
        tipoResposta: "data",
        obrigatorio: false,
      },
    ],
    tiposConclusao: [
      "Relatório entregue com ocorrências identificadas",
      "Nada consta em B.O.s e esfera criminal",
      "Encaminhado para providências jurídicas",
    ],
    trilhaStatus: {
      ativa: true,
      etapas: [
        {
          id: "bo_pendente",
          ordem: 1,
          inicial: true,
          pulavel: false,
          opcoes: [
            {
              id: "pendente",
              nome: "Pendente",
              statusMacro: "pendente",
              cor: "amber",
              exigeTipoConclusao: false,
            },
          ],
        },
        {
          id: "bo_consulta",
          ordem: 2,
          inicial: false,
          pulavel: false,
          opcoes: [
            {
              id: "opt_consulta_bo",
              nome: "Consulta de B.O.s & Tribunais",
              statusMacro: "em andamento",
              cor: "blue",
              exigeTipoConclusao: false,
            },
          ],
        },
        {
          id: "bo_validacao",
          ordem: 3,
          inicial: false,
          pulavel: true,
          opcoes: [
            {
              id: "opt_validacao_bo",
              nome: "Validação Analítica",
              statusMacro: "em andamento",
              cor: "purple",
              exigeTipoConclusao: false,
            },
          ],
        },
        {
          id: "bo_concluido",
          ordem: 4,
          inicial: false,
          pulavel: false,
          opcoes: [
            {
              id: "opt_bo_concluido",
              nome: "Concluído",
              statusMacro: "concluído",
              cor: "emerald",
              exigeTipoConclusao: true,
            },
          ],
        },
      ],
    },
  },
];

export function createInitialTicketsMockState(nowMs = Date.now()) {
  const iso = (minutesAgo) => new Date(nowMs - minutesAgo * 60_000).toISOString();

  const tickets = [
    {
      id: "TVG-2026-0104",
      protocolo: "TVG-2026-0104",
      clienteId: MOCK_CLIENT_INFO.id,
      clienteNome: MOCK_CLIENT_INFO.nome,
      clienteCor: MOCK_CLIENT_INFO.corSistema,
      timeCliente: "Gestão de Ativos",
      solicitacaoId: "mod_recuperacao_ativos",
      solicitacaoNome: "Recuperação de Ativos Diversos",
      categoria: "Recuperação de Ativos Diversos",
      titulo:
        "Gerador Diesel 150 kVA — Inadimplência e suspeita de apropriação indébita",
      cidadeUf: "Campinas - SP",
      uf: "SP",
      cidade: "Campinas",
      slaHoras: 24,
      uenNome: "Recuperação de Ativos",
      diretoriaNome: "DIPS • Operações & Inteligência",
      criadoPorUid: "usr_cliente_demo",
      criadoPorNome: "Mariana Costa",
      criadoPorEmail: "mariana.costa@transvanguard.com.br",
      tratadoPorUid: "usr_analista_demo",
      tratadoPorNome: "Rafael Mendes",
      dataAbertura: iso(1520),
      ultimaAtualizacao: iso(14),
      status: "campo",
      substatusId: "opt_campo",
      substatusNome: "Diligência em Campo",
      substatusCor: "indigo",
      statusMacro: "em andamento",
      trilhaStatusSnapshot: MOCK_SOLICITACOES_MODELOS[0].trilhaStatus,
      tiposConclusaoModelo: MOCK_SOLICITACOES_MODELOS[0].tiposConclusao,
      tiposConclusaoSubstatusModelo: {},
      tipoConclusao: "",
      respostas: [
        {
          id: "r1",
          titulo:
            "Cenário da ocorrência (Apropriação indébita, Inadimplência ou Risco de furto)",
          pergunta:
            "Cenário da ocorrência (Apropriação indébita, Inadimplência ou Risco de furto)",
          tipoResposta: "texto_curto",
          resposta: "Inadimplência contratual (42 dias) e apropriação indébita",
        },
        {
          id: "r2",
          titulo:
            "Equipamento / ativo e identificação (Nº de série, patrimônio ou chassi)",
          pergunta:
            "Equipamento / ativo e identificação (Nº de série, patrimônio ou chassi)",
          tipoResposta: "texto_curto",
          resposta: "Gerador Stemac 150 kVA • Patrimônio PAT-4829 • Série STM-90412",
        },
        {
          id: "r3",
          titulo: "Locatário / possuidor (Nome ou Razão Social e CPF/CNPJ)",
          pergunta: "Locatário / possuidor (Nome ou Razão Social e CPF/CNPJ)",
          tipoResposta: "texto_curto",
          resposta: "Obras & Infraestrutura Meridional Ltda • CNPJ 12.345.678/0001-90",
        },
        {
          id: "r4",
          titulo: "Último endereço conhecido e histórico contratual",
          pergunta: "Último endereço conhecido e histórico contratual",
          tipoResposta: "texto_longo",
          resposta:
            "Alocado inicialmente em canteiro na Rod. Santos Dumont, km 72 (Campinas). Obra foi encerrada sem devolução do gerador e o locatário parou de atender contatos.",
        },
        {
          id: "r5",
          titulo: "Data de vencimento ou limite de devolução",
          pergunta: "Data de vencimento ou limite de devolução",
          tipoResposta: "data",
          resposta: iso(42 * 1440).slice(0, 10),
        },
      ],
      anexos: [
        {
          id: "anx_104_1",
          nome: "contrato-locacao-PAT4829.pdf",
          tipo: "application/pdf",
          tamanho: 312400,
          url: "#anexo-1",
        },
        {
          id: "anx_104_2",
          nome: "nota-fiscal-remessa-gerador.pdf",
          tipo: "application/pdf",
          tamanho: 184320,
          url: "#anexo-2",
        },
      ],
      checkpoints: [
        {
          id: "cp_104_1",
          autorUid: "usr_cliente_demo",
          autorNome: "Mariana Costa",
          autorRole: "cliente",
          autorOrigem: "cliente",
          autorTimeCliente: "Gestão de Ativos",
          texto:
            "Pessoal, o locatário está com 42 dias de atraso e não devolveu o gerador após o encerramento da obra em Campinas. Precisamos localizar o equipamento antes que seja transferido para outro estado.",
          criadoEm: iso(1518),
          marco: null,
          imagens: [],
          arquivos: [],
        },
        {
          id: "cp_104_2",
          autorUid: "usr_analista_demo",
          autorNome: "Rafael Mendes",
          autorRole: "operador",
          autorOrigem: "interno",
          autorRoleLabel: "Time Interno • Odeen",
          texto:
            "Oi Mariana! Já assumi o caso por aqui e iniciamos o levantamento dos vínculos do locatário e do último ponto de telemetria.",
          criadoEm: iso(1495),
          marco: {
            titulo: "Triagem e levantamento iniciados",
            cor: "blue",
          },
          imagens: [],
          arquivos: [],
        },
        {
          id: "cp_104_3",
          autorUid: "usr_analista_demo",
          autorNome: "Rafael Mendes",
          autorRole: "operador",
          autorOrigem: "interno",
          autorRoleLabel: "Time Interno • Odeen",
          texto:
            "Você consegue confirmar se houve alguma notificação extrajudicial enviada ao CNPJ antes da abertura deste ticket?",
          criadoEm: iso(1493),
          marco: null,
          imagens: [],
          arquivos: [],
        },
        {
          id: "cp_104_4",
          autorUid: "usr_cliente_demo_2",
          autorNome: "Carlos Eduardo",
          autorRole: "cliente",
          autorOrigem: "cliente",
          autorTimeCliente: "Jurídico & Prevenção",
          texto:
            "Sim, enviamos notificação formal semana passada por AR e e-mail, mas voltou sem resposta. Segue a cópia assinada pelo nosso jurídico para ajudar na abordagem.",
          criadoEm: iso(210),
          marco: null,
          replyTo: {
            id: "cp_104_3",
            autorNome: "Rafael Mendes",
            texto:
              "Você consegue confirmar se houve alguma notificação extrajudicial enviada ao CNPJ antes da abertura deste ticket?",
          },
          imagens: [],
          arquivos: [
            {
              id: "ar_cp_104",
              nome: "notificacao-extrajudicial-PAT4829.pdf",
              tamanho: 148200,
            },
          ],
        },
        {
          id: "cp_104_5",
          autorUid: "usr_analista_demo",
          autorNome: "Rafael Mendes",
          autorRole: "operador",
          autorOrigem: "interno",
          autorRoleLabel: "Time Interno • Odeen",
          texto:
            "Perfeito, Carlos! Recebido aqui. Cruzamos o histórico de guincho e identificamos que o equipamento foi levado para um galpão secundário no Distrito Industrial de Campinas.",
          criadoEm: iso(46),
          marco: null,
          imagens: [],
          arquivos: [],
        },
        {
          id: "cp_104_6",
          autorUid: "usr_analista_demo",
          autorNome: "Rafael Mendes",
          autorRole: "operador",
          autorOrigem: "interno",
          autorRoleLabel: "Time Interno • Odeen",
          texto:
            "Nossa equipe de campo acabou de confirmar visualmente o gerador PAT-4829 no pátio e já está em contato com o responsável no local para devolução amigável ou lavratura de B.O.",
          criadoEm: iso(44),
          marco: {
            titulo: "Ativo localizado em pátio — equipe no local",
            cor: "emerald",
          },
          imagens: [],
          arquivos: [],
        },
        {
          id: "cp_104_7",
          autorUid: "usr_cliente_demo",
          autorNome: "Mariana Costa",
          autorRole: "cliente",
          autorOrigem: "cliente",
          autorTimeCliente: "Gestão de Ativos",
          texto:
            "Excelente retorno! Se aceitarem entrega voluntária hoje, já deixei a transportadora de sobreaviso para retirada.",
          criadoEm: iso(14),
          marco: null,
          imagens: [],
          arquivos: [],
        },
      ],
    },
    {
      id: "TVG-2026-0106",
      protocolo: "TVG-2026-0106",
      clienteId: MOCK_CLIENT_INFO.id,
      clienteNome: MOCK_CLIENT_INFO.nome,
      clienteCor: MOCK_CLIENT_INFO.corSistema,
      timeCliente: "Prevenção de Perdas",
      solicitacaoId: "mod_recuperacao_ativos",
      solicitacaoNome: "Recuperação de Ativos Diversos",
      categoria: "Recuperação de Ativos Diversos",
      titulo:
        "Compressor Atlas Copco XAS 186 — Movimentação suspeita com possibilidade de furto",
      cidadeUf: "Guarulhos - SP",
      uf: "SP",
      cidade: "Guarulhos",
      slaHoras: 24,
      uenNome: "Recuperação de Ativos",
      diretoriaNome: "DIPS • Operações & Inteligência",
      criadoPorUid: "usr_cliente_demo",
      criadoPorNome: "Mariana Costa",
      criadoPorEmail: "mariana.costa@transvanguard.com.br",
      tratadoPorUid: null,
      tratadoPorNome: null,
      dataAbertura: iso(35),
      ultimaAtualizacao: iso(35),
      status: "pendente",
      substatusId: "pendente",
      substatusNome: "Pendente",
      substatusCor: "amber",
      statusMacro: "pendente",
      trilhaStatusSnapshot: MOCK_SOLICITACOES_MODELOS[0].trilhaStatus,
      tiposConclusaoModelo: MOCK_SOLICITACOES_MODELOS[0].tiposConclusao,
      tiposConclusaoSubstatusModelo: {},
      tipoConclusao: "",
      respostas: [
        {
          id: "r1",
          titulo:
            "Cenário da ocorrência (Apropriação indébita, Inadimplência ou Risco de furto)",
          pergunta:
            "Cenário da ocorrência (Apropriação indébita, Inadimplência ou Risco de furto)",
          tipoResposta: "texto_curto",
          resposta: "Possibilidade de furto — retirada fora de janela autorizada",
        },
        {
          id: "r2",
          titulo:
            "Equipamento / ativo e identificação (Nº de série, patrimônio ou chassi)",
          pergunta:
            "Equipamento / ativo e identificação (Nº de série, patrimônio ou chassi)",
          tipoResposta: "texto_curto",
          resposta: "Compressor Atlas Copco XAS 186 • Patrimônio CMP-1182",
        },
        {
          id: "r3",
          titulo: "Locatário / possuidor (Nome ou Razão Social e CPF/CNPJ)",
          pergunta: "Locatário / possuidor (Nome ou Razão Social e CPF/CNPJ)",
          tipoResposta: "texto_curto",
          resposta: "Base Logística Cumbica S/S • CNPJ 98.765.432/0001-10",
        },
        {
          id: "r4",
          titulo: "Último endereço conhecido e histórico contratual",
          pergunta: "Último endereço conhecido e histórico contratual",
          tipoResposta: "texto_longo",
          resposta:
            "Equipamento saiu da área cercada na madrugada sem ordem de coleta. Último pulso próximo à Via Dutra km 214.",
        },
      ],
      anexos: [],
      checkpoints: [
        {
          id: "cp_106_1",
          autorUid: "usr_cliente_demo",
          autorNome: "Mariana Costa",
          autorRole: "cliente",
          autorOrigem: "cliente",
          autorTimeCliente: "Prevenção de Perdas",
          texto:
            "Abrimos com urgência devido ao risco de furto em Guarulhos. O equipamento deixou o perímetro sem autorização.",
          criadoEm: iso(35),
          marco: null,
          imagens: [],
          arquivos: [],
        },
      ],
    },
    {
      id: "TVG-2026-0105",
      protocolo: "TVG-2026-0105",
      clienteId: MOCK_CLIENT_INFO.id,
      clienteNome: MOCK_CLIENT_INFO.nome,
      clienteCor: MOCK_CLIENT_INFO.corSistema,
      timeCliente: "Compliance & Risco",
      solicitacaoId: "mod_background_check",
      solicitacaoNome: "Background Check (Pessoa / Empresa)",
      categoria: "Background Check (Pessoa / Empresa)",
      titulo:
        "Background Check — Análise crítica de locatário e sócios antes da liberação de frota",
      cidadeUf: "Curitiba - PR",
      uf: "PR",
      cidade: "Curitiba",
      slaHoras: 8,
      uenNome: "Background Check & Due Diligence",
      diretoriaNome: "DIPS • Inteligência",
      criadoPorUid: "usr_cliente_demo_2",
      criadoPorNome: "Carlos Eduardo",
      criadoPorEmail: "carlos.eduardo@transvanguard.com.br",
      tratadoPorUid: "usr_analista_bgc",
      tratadoPorNome: "Camila Ferreira",
      dataAbertura: iso(420),
      ultimaAtualizacao: iso(62),
      status: "em tratativa",
      substatusId: "opt_analise_critica",
      substatusNome: "Análise Crítica & OSINT",
      substatusCor: "purple",
      statusMacro: "em andamento",
      trilhaStatusSnapshot: MOCK_SOLICITACOES_MODELOS[1].trilhaStatus,
      tiposConclusaoModelo: MOCK_SOLICITACOES_MODELOS[1].tiposConclusao,
      tiposConclusaoSubstatusModelo: {},
      tipoConclusao: "",
      respostas: [
        {
          id: "r1",
          titulo: "Tipo de análise (Pessoa Física ou Empresa)",
          pergunta: "Tipo de análise (Pessoa Física ou Empresa)",
          tipoResposta: "texto_curto",
          resposta: "Empresa e Sócios-Administradores (PJ + PF)",
        },
        {
          id: "r2",
          titulo: "Nome completo ou Razão Social",
          pergunta: "Nome completo ou Razão Social",
          tipoResposta: "texto_curto",
          resposta: "Construtora Horizonte Sul Ltda • Sócio: Marcos Paulo Nogueira",
        },
        {
          id: "r3",
          titulo: "Documento (CPF ou CNPJ)",
          pergunta: "Documento (CPF ou CNPJ)",
          tipoResposta: "texto_curto",
          resposta: "CNPJ 45.678.901/0001-22 / CPF ***.456.789-**",
        },
        {
          id: "r4",
          titulo: "Finalidade da análise crítica e pontos de atenção",
          pergunta: "Finalidade da análise crítica e pontos de atenção",
          tipoResposta: "texto_longo",
          resposta:
            "Homologação para contrato de locação de 6 plataformas elevatórias por 12 meses. Validar passivo cível, protestos e empresas coligadas.",
        },
      ],
      anexos: [
        {
          id: "anx_105_1",
          nome: "contrato-social-horizonte-sul.pdf",
          tipo: "application/pdf",
          tamanho: 215040,
          url: "#anexo-bgc-1",
        },
      ],
      checkpoints: [
        {
          id: "cp_105_1",
          autorUid: "usr_cliente_demo_2",
          autorNome: "Carlos Eduardo",
          autorRole: "cliente",
          autorOrigem: "cliente",
          autorTimeCliente: "Compliance & Risco",
          texto:
            "Camila, precisamos aprovar essa homologação ainda hoje caso não haja risco grave de inadimplência ou processo de apropriação anterior.",
          criadoEm: iso(410),
          marco: null,
          imagens: [],
          arquivos: [],
        },
        {
          id: "cp_105_2",
          autorUid: "usr_analista_bgc",
          autorNome: "Camila Ferreira",
          autorRole: "operador",
          autorOrigem: "interno",
          autorRoleLabel: "Time Interno • Odeen",
          texto:
            "Oi Carlos! Já concluímos a coleta nas bases societárias e financeiras. Identificamos 2 ações cíveis antigas já baixadas e nenhuma restrição trabalhista crítica.",
          criadoEm: iso(95),
          marco: {
            titulo: "Coleta cadastral e societária finalizada",
            cor: "blue",
          },
          imagens: [],
          arquivos: [],
        },
        {
          id: "cp_105_3",
          autorUid: "usr_analista_bgc",
          autorNome: "Camila Ferreira",
          autorRole: "operador",
          autorOrigem: "interno",
          autorRoleLabel: "Time Interno • Odeen",
          texto:
            "Agora estou fechando a análise crítica cruzando o sócio-administrador com empresas coligadas e presença OSINT para te entregar o parecer final.",
          criadoEm: iso(62),
          marco: null,
          imagens: [],
          arquivos: [],
        },
      ],
    },
    {
      id: "TVG-2026-0101",
      protocolo: "TVG-2026-0101",
      clienteId: MOCK_CLIENT_INFO.id,
      clienteNome: MOCK_CLIENT_INFO.nome,
      clienteCor: MOCK_CLIENT_INFO.corSistema,
      timeCliente: "Jurídico & Prevenção",
      solicitacaoId: "mod_levantamento_info",
      solicitacaoNome: "Levantamento de Informações (Pessoa / Empresa)",
      categoria: "Levantamento de Informações (Pessoa / Empresa)",
      titulo:
        "Levantamento cadastral — Localização de endereço atual e vínculos de fiador",
      cidadeUf: "São Paulo - SP",
      uf: "SP",
      cidade: "São Paulo",
      slaHoras: 12,
      uenNome: "Inteligência Investigativa",
      diretoriaNome: "DIPS • Inteligência",
      criadoPorUid: "usr_cliente_demo",
      criadoPorNome: "Mariana Costa",
      criadoPorEmail: "mariana.costa@transvanguard.com.br",
      tratadoPorUid: "usr_analista_demo",
      tratadoPorNome: "Rafael Mendes",
      dataAbertura: iso(980),
      ultimaAtualizacao: iso(190),
      status: "em tratativa",
      substatusId: "opt_pesquisa",
      substatusNome: "Levantamento & Vínculos",
      substatusCor: "blue",
      statusMacro: "em andamento",
      trilhaStatusSnapshot: MOCK_SOLICITACOES_MODELOS[2].trilhaStatus,
      tiposConclusaoModelo: MOCK_SOLICITACOES_MODELOS[2].tiposConclusao,
      tiposConclusaoSubstatusModelo: {},
      tipoConclusao: "",
      respostas: [
        {
          id: "r1",
          titulo: "Alvo do levantamento (Nome ou Razão Social)",
          pergunta: "Alvo do levantamento (Nome ou Razão Social)",
          tipoResposta: "texto_curto",
          resposta: "Henrique Almeida Prado",
        },
        {
          id: "r2",
          titulo: "CPF ou CNPJ do alvo",
          pergunta: "CPF ou CNPJ do alvo",
          tipoResposta: "texto_curto",
          resposta: "***.782.194-**",
        },
        {
          id: "r3",
          titulo: "Objetivo do levantamento e dados iniciais conhecidos",
          pergunta: "Objetivo do levantamento e dados iniciais conhecidos",
          tipoResposta: "texto_longo",
          resposta:
            "Precisamos localizar endereço comercial/residencial atualizado, telefones ativos e participações em outras empresas para citação judicial.",
        },
      ],
      anexos: [],
      checkpoints: [
        {
          id: "cp_101_1",
          autorUid: "usr_cliente_demo",
          autorNome: "Mariana Costa",
          autorRole: "cliente",
          autorOrigem: "cliente",
          autorTimeCliente: "Jurídico & Prevenção",
          texto:
            "O endereço antigo na Zona Sul não recebe correspondência. Precisamos confirmar onde ele atua atualmente.",
          criadoEm: iso(970),
          marco: null,
          imagens: [],
          arquivos: [],
        },
        {
          id: "cp_101_2",
          autorUid: "usr_analista_demo",
          autorNome: "Rafael Mendes",
          autorRole: "operador",
          autorOrigem: "interno",
          autorRoleLabel: "Time Interno • Odeen",
          texto:
            "Oi Mariana! Levantamos uma empresa aberta em sociedade há 4 meses na região da Lapa e dois telefones ativos vinculados ao CPF. Estou validando a confirmação de endereço para fechar o dossiê.",
          criadoEm: iso(190),
          marco: {
            titulo: "Novo vínculo societário identificado",
            cor: "blue",
          },
          imagens: [],
          arquivos: [],
        },
      ],
    },
    {
      id: "TVG-2026-0098",
      protocolo: "TVG-2026-0098",
      clienteId: MOCK_CLIENT_INFO.id,
      clienteNome: MOCK_CLIENT_INFO.nome,
      clienteCor: MOCK_CLIENT_INFO.corSistema,
      timeCliente: "Compliance & Risco",
      solicitacaoId: "mod_levantamento_bo_criminal",
      solicitacaoNome: "Levantamento de B.O.s e Criminais",
      categoria: "Levantamento de B.O.s e Criminais",
      titulo:
        "Levantamento de B.O.s e Criminais — Operador terceirizado para planta crítica",
      cidadeUf: "Belo Horizonte - MG",
      uf: "MG",
      cidade: "Belo Horizonte",
      slaHoras: 12,
      uenNome: "Inteligência Investigativa",
      diretoriaNome: "DIPS • Inteligência",
      criadoPorUid: "usr_cliente_demo",
      criadoPorNome: "Mariana Costa",
      criadoPorEmail: "mariana.costa@transvanguard.com.br",
      tratadoPorUid: "usr_analista_bgc",
      tratadoPorNome: "Camila Ferreira",
      dataAbertura: iso(2900),
      ultimaAtualizacao: iso(1680),
      status: "concluído",
      substatusId: "opt_bo_concluido",
      substatusNome: "Concluído",
      substatusCor: "emerald",
      statusMacro: "concluído",
      trilhaStatusSnapshot: MOCK_SOLICITACOES_MODELOS[3].trilhaStatus,
      tiposConclusaoModelo: MOCK_SOLICITACOES_MODELOS[3].tiposConclusao,
      tiposConclusaoSubstatusModelo: {},
      tipoConclusao: "Relatório entregue com ocorrências identificadas",
      respostas: [
        {
          id: "r1",
          titulo: "Nome completo ou Razão Social pesquisada",
          pergunta: "Nome completo ou Razão Social pesquisada",
          tipoResposta: "texto_curto",
          resposta: "Renato Oliveira Siqueira",
        },
        {
          id: "r2",
          titulo: "CPF / CNPJ (e RG ou Data de nascimento se PF)",
          pergunta: "CPF / CNPJ (e RG ou Data de nascimento se PF)",
          tipoResposta: "texto_curto",
          resposta: "***.319.840-** • Nasc. 14/08/1987",
        },
        {
          id: "r3",
          titulo:
            "Foco da consulta (Boletins de Ocorrência, Processos Criminais ou ambos) e contexto",
          pergunta:
            "Foco da consulta (Boletins de Ocorrência, Processos Criminais ou ambos) e contexto",
          tipoResposta: "texto_longo",
          resposta:
            "Verificar ocorrências policiais (B.O.s) e processos criminais antes de conceder acesso autônomo ao pátio de equipamentos.",
        },
      ],
      anexos: [],
      checkpoints: [
        {
          id: "cp_098_1",
          autorUid: "usr_cliente_demo",
          autorNome: "Mariana Costa",
          autorRole: "cliente",
          autorOrigem: "cliente",
          autorTimeCliente: "Compliance & Risco",
          texto:
            "Precisamos checar B.O.s e antecedentes criminais antes de liberar o crachá de acesso do operador.",
          criadoEm: iso(2880),
          marco: null,
          imagens: [],
          arquivos: [],
        },
        {
          id: "cp_098_2",
          autorUid: "usr_analista_bgc",
          autorNome: "Camila Ferreira",
          autorRole: "operador",
          autorOrigem: "interno",
          autorRoleLabel: "Time Interno • Odeen",
          texto:
            "Consulta finalizada, Mariana! Constatamos 1 registro de B.O. anterior envolvendo apropriação de equipamento e 1 processo criminal em andamento na comarca de Contagem. Segue o relatório detalhado em anexo.",
          criadoEm: iso(1680),
          marco: {
            titulo: "Relatório de B.O.s e criminais entregue",
            cor: "emerald",
          },
          imagens: [],
          arquivos: [
            {
              id: "arq_bo_098",
              nome: "relatorio-levantamento-bo-criminal.pdf",
              tamanho: 286720,
            },
          ],
        },
      ],
    },
  ];

  return {
    cliente: MOCK_CLIENT_INFO,
    modelos: MOCK_SOLICITACOES_MODELOS,
    tickets,
    usuarioClienteAtual: {
      uid: "usr_cliente_demo",
      nome: "Mariana Costa",
      email: "mariana.costa@transvanguard.com.br",
      timeCliente: "Gestão de Ativos",
    },
    usuarioInternoAtual: {
      uid: "usr_analista_demo",
      nome: "Rafael Mendes",
      email: "rafael.mendes@odeen.com.br",
    },
  };
}

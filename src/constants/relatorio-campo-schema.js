export const HOUVE_ALTERACOES_OPCOES = ["Sim", "Não", "Não se aplica"];

export const TIPOS_GABINETE_OPCOES = [
  "Gabinete Simples",
  "Gabinete Duplo",
  "Dois Gabinetes",
  "Container",
  "Biosite",
];

export const TIPOS_REDE_OPCOES = ["Greenfield", "Brownfield", "Rooftop"];

export const TIPOS_SERVICO_RELATORIO_OPCOES = [
  "Instalação de Proteção",
  "Manutenção Corretiva",
  "Manutenção Preventiva",
  "Remoção de Proteção",
  "Vistoria",
];

export const SUB_STATUS_RELATORIO_OPCOES = [
  "Instalação de Sensor de Presença",
  "Câmera Externa Offline",
  "Câmera Interna Offline",
  "Sirene Offline",
  "Ajustar Porta do Gabinete",
  "Readequação",
  "Limpeza",
  "Abertura de Gabinete",
];

export const ORIGEM_FINALIZACAO_OPCOES = [
  "Odeen",
  "Problemas de Energia no Site",
  "Problemas de Infraestrutura no Site",
];

export const DUPLA_VALIDACAO_OPCOES = [
  "Instalação de Sensor de Presença",
  "Câmera Externa Offline",
  "Câmera Interna Offline",
  "Sistema Offline",
  "Ajustar porta do Gabinete",
  "Abertura de Gabinete",
];

/**
 * Schema configurável das 5 fases de preenchimento em campo.
 * Estruturado em JSON puro para que futuramente uma tela administrativa
 * possa salvar e customizar os campos em 'config_telecom/relatorio_campo_schema'
 * sem alterar o motor de renderização da página pública.
 *
 * Tipos de campo suportados:
 * - "checklist_buttons": botões onde o técnico marca tudo o que consta no site
 * - "photo_only": foto direta obrigatória/opcional
 * - "conditional_photo": pergunta Sim/Não -> se Sim pede foto; se Não pula,
 *   exceto quando `fotoObrigatoriaMesmoSeNao: true` (exige foto mesmo se Não)
 * - "battery_interconnection": pergunta Sim/Não -> se Sim pede foto e habilita
 *   a aba/bloco de gravação/envio de vídeo na Fase 4
 * - "textarea": observações em texto livre
 */
export const DEFAULT_RELATORIO_CAMPO_SCHEMA = [
  {
    id: "fase_1_checklist",
    ordem: 1,
    titulo: "Fase 1 — Checklist",
    subtitulo: "Toque nos itens e recursos presentes no site no momento da vistoria.",
    campos: [
      {
        id: "itensPresentes",
        tipo: "checklist_buttons",
        label: "Itens identificados no site",
        obrigatorio: true,
        opcoes: [
          "Gradil de Proteção",
          "Grade GPON",
          "Cadeado Padrão",
          "Câmera Externa",
          "Câmera Interna",
          "Sensor de Porta",
          "Sensor de Presença",
          "Sirene",
          "Central SCI2 / Kit Odeen",
          "Bateria Estacionária",
          "Fibra Ótica",
          "Conectividade 4G",
          "Tag Munin",
          "Aterramento",
        ],
      },
    ],
  },
  {
    id: "fase_2_chegada",
    ordem: 2,
    titulo: "Fase 2 — Chegada ao Site",
    subtitulo: "Registre as condições externas e estruturais na chegada ao local.",
    campos: [
      {
        id: "fachadaSite",
        tipo: "photo_only",
        label: "Foto Panorâmica / Fachada do Site",
        descricao: "Capture uma visão ampla identificando o site e seu entorno.",
        obrigatorio: true,
      },
      {
        id: "possuiGradilIntegro",
        tipo: "conditional_photo",
        label: "Possui gradil / fechamento externo íntegro?",
        descricao:
          "Foto obrigatória mesmo se não houver gradil ou se houver avaria, registrando o local.",
        obrigatorio: true,
        fotoObrigatoriaMesmoSeNao: true,
      },
      {
        id: "portaGabineteIntegra",
        tipo: "conditional_photo",
        label: "Porta e fechadura do gabinete estão íntegras?",
        descricao:
          "Foto obrigatória tanto da porta íntegra quanto de eventual dano/arrombamento.",
        obrigatorio: true,
        fotoObrigatoriaMesmoSeNao: true,
      },
    ],
  },
  {
    id: "fase_3_equipamentos",
    ordem: 3,
    titulo: "Fase 3 — Equipamentos",
    subtitulo: "Verifique cada equipamento instalado e registre a foto correspondente.",
    campos: [
      {
        id: "kitCentralOdeen",
        tipo: "conditional_photo",
        label: "Possui Central / Kit Odeen instalado?",
        descricao:
          "Foto obrigatória mesmo se não houver (registre o espaço interno do gabinete).",
        obrigatorio: true,
        fotoObrigatoriaMesmoSeNao: true,
      },
      {
        id: "cameraExterna",
        tipo: "conditional_photo",
        label: "Possui Câmera Externa?",
        descricao: "Se sim, tire foto da câmera instalada. Se não houver, pule.",
        obrigatorio: true,
        fotoObrigatoriaMesmoSeNao: false,
      },
      {
        id: "cameraInterna",
        tipo: "conditional_photo",
        label: "Possui Câmera Interna?",
        descricao: "Se sim, tire foto da câmera interna. Se não houver, pule.",
        obrigatorio: true,
        fotoObrigatoriaMesmoSeNao: false,
      },
      {
        id: "sensoresInstalados",
        tipo: "conditional_photo",
        label: "Possui Sensor de Presença / Sensor de Porta?",
        descricao: "Se sim, registre foto do sensor instalado.",
        obrigatorio: true,
        fotoObrigatoriaMesmoSeNao: false,
      },
      {
        id: "sireneInstalada",
        tipo: "conditional_photo",
        label: "Possui Sirene instalada?",
        descricao: "Se sim, registre foto da sirene.",
        obrigatorio: true,
        fotoObrigatoriaMesmoSeNao: false,
      },
    ],
  },
  {
    id: "fase_4_autonomia",
    ordem: 4,
    titulo: "Fase 4 — Autonomia",
    subtitulo: "Inspeção de energia, banco de baterias e eventual interligação.",
    campos: [
      {
        id: "bancoBaterias",
        tipo: "conditional_photo",
        label: "Possui Banco de Baterias no gabinete?",
        descricao:
          "Foto obrigatória mesmo se não houver baterias (registre o compartimento).",
        obrigatorio: true,
        fotoObrigatoriaMesmoSeNao: true,
      },
      {
        id: "retificadoraEnergia",
        tipo: "conditional_photo",
        label: "Possui Retificadora / Quadro de Energia operante?",
        descricao: "Se sim, registre foto do painel/visor da fonte.",
        obrigatorio: true,
        fotoObrigatoriaMesmoSeNao: false,
      },
      {
        id: "houveInterligacaoBaterias",
        tipo: "battery_interconnection",
        label: "Houve interligação de baterias?",
        descricao:
          "Caso positivo, registre a foto dos cabos/bornes e grave/envie o vídeo comprobatório na aba de vídeo.",
        obrigatorio: true,
        fotoObrigatoriaMesmoSeNao: false,
        videoObrigatorioSeSim: true,
      },
    ],
  },
  {
    id: "fase_5_finalizacao",
    ordem: 5,
    titulo: "Fase 5 — Finalização",
    subtitulo: "Confirmação de fechamento, limpeza do site e observações finais.",
    campos: [
      {
        id: "gabineteTrancadoFinal",
        tipo: "photo_only",
        label: "Foto Final — Gabinete Trancado e Site Limpo",
        descricao: "Registre o gabinete devidamente fechado após a conclusão.",
        obrigatorio: true,
      },
      {
        id: "observacoesCampo",
        tipo: "textarea",
        label: "Observações do Técnico de Campo",
        descricao: "Relate detalhes relevantes, pendências ou ocorrências em campo.",
        obrigatorio: false,
      },
    ],
  },
];

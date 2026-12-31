import {
  LayoutDashboard,
  Radio,
  AlertTriangle,
  Search,
  Activity,
  ShieldCog,
  ShieldCheck,
  Users,
  UsersRound,
  Network,
  ClipboardList,
  Building,
  ScrollText,
  Terminal,
  CalendarRange,
  CalendarDays,
  ArrowLeftRight,
  Coins,
  UserSearch,
  UserCheck,
  ClipboardCheck,
  Briefcase,
  Ticket,
  FilePlus2,
  History,
  BrainCircuit,
  RadioTower,
  ClipboardList as ClipboardListIcon,
  SlidersHorizontal,
  MapPin,
  MonitorActivity,
  Database,
  Siren,
  Wrench,
  DoorOpen,
  Clock,
  MonitorCog,
  LaptopMinimalCheck,
  Contact,
  Settings2,
  HatGlasses,
  FilePlus,
  FileSearchCorner,
  BoxesLinked,
  Gauge,
  Newspaper,
  UserGroup,
  CalendarArrowRight,
  CalendarClock,
  Target,
  ShieldUser,
  IdCardLanyard,
  Binoculars,
  DoorClosedCog,
  SquareKanban,
  MessageSquare,
  Wallet,
  Receipt,
  BuildingComplex,
  Radar,
  Calculator,
  MapPinned,
  Star
} from "lucide-react";

export const SIDEBAR_MENU = [
  {
    id: "gerencia",
    label: "Gerência",
    href: "/gerencia",
    icon: ShieldCog,
    color: "zinc",
    activeClass:
      "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs",
    hoverClass:
      "hover:bg-zinc-200/70 hover:text-zinc-900 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100",
    iconColorClass: "text-zinc-600 dark:text-zinc-400",
    dotClass: "bg-zinc-500",
    children: [
      // Pessoas
      {
        id: "gerencia-pessoas",
        label: "Pessoas",
        icon: Users,
        children: [
          {
            id: "gerencia-usuarios-internos",
            label: "Usuários Internos",
            href: "/gerencia/usuarios/internos",
            icon: ShieldUser,
          },
          {
            id: "gerencia-usuarios-grupos-acesso",
            label: "Acessos e Permissões",
            href: "/gerencia/usuarios/grupos-acesso",
            icon: DoorClosedCog,
          },
          {
            id: "gerencia-equipes",
            label: "Diretorias e UENs",
            href: "/gerencia/equipes",
            icon: Network,
          },
          {
            id: "gerencia-meu-time",
            label: "Meu Time",
            href: "/gerencia/meu-time",
            icon: UsersRound,
          },
          {
            id: "gerencia-escalas",
            label: "Escalas",
            href: "/gerencia/escalas",
            icon: CalendarRange,
          },
        ],
      },
      // Portal do Cliente
      {
        id: "gerencia-clientes",
        label: "Portal do Cliente",
        icon: BuildingComplex,
        children: [
          {
            id: "gerencia-clientes-empresas",
            label: "Clientes",
            href: "/gerencia/portal-do-cliente/clientes",
            icon: Building,
          },
          {
            id: "gerencia-usuarios-clientes",
            label: "Usuários",
            href: "/gerencia/portal-do-cliente/usuarios",
            icon: IdCardLanyard,
          },
          {
            id: "gerencia-clientes-grupos-acesso",
            label: "Grupos de Acesso",
            href: "/gerencia/portal-do-cliente/grupos-acesso",
            icon: ShieldCheck,
          },
        ],
      },
      {
        id: "gerencia-solicitacoes",
        label: "Solicitações",
        href: "/gerencia/solicitacoes",
        icon: ClipboardList,
      },
      {
        id: "gerencia-dop",
        label: "DOP",
        href: "/gerencia/dop",
        icon: Radio,
      },
      {
        id: "gerencia-valores",
        label: "Valores",
        href: "/gerencia/valores",
        icon: Coins,
      },
    ],
  },
  {
    id: "inteligencia",
    label: "Inteligência",
    href: "/inteligencia",
    icon: BrainCircuit,
    color: "zinc",
    activeClass:
      "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs",
    hoverClass:
      "hover:bg-zinc-200/70 hover:text-zinc-900 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100",
    iconColorClass: "text-zinc-600 dark:text-zinc-400",
    dotClass: "bg-zinc-500",
    children: [
      {
        id: "inteligencia-telecom",
        label: "Telecomunicações",
        href: "/inteligencia/telecom",
        icon: RadioTower,
        children: [
          {
            id: "inteligencia-telecom-controle",
            label: "Controle",
            href: "/inteligencia/telecom/controle",
            icon: SlidersHorizontal,
            children: [
              {
                id: "inteligencia-telecom-controle-sites",
                label: "Sites",
                href: "/inteligencia/telecom/controle/sites",
                icon: MapPin,
                children: [
                  {
                    id: "inteligencia-telecom-controle-sites-odeen",
                    label: "Monitorados",
                    href: "/inteligencia/telecom/controle/sites/odeen",
                    icon: MonitorActivity,
                  },
                  {
                    id: "inteligencia-telecom-controle-sites-gerais",
                    label: "Base Geral",
                    href: "/inteligencia/telecom/controle/sites/gerais",
                    icon: Database,
                  },
                ],
              },
              {
                id: "inteligencia-telecom-controle-furtos",
                label: "Furtos",
                href: "/inteligencia/telecom/controle/furtos",
                icon: Siren
              },
              {
                id: "inteligencia-telecom-controle-checklists",
                label: "Checklist",
                href: "/inteligencia/telecom/controle/checklists",
                icon: ClipboardList
                }
            ],
          },
          {
                id: "inteligencia-telecom-tecnicos",
                label: "Técnicos",
                href: "/inteligencia/telecom/tecnicos",
                icon: Wrench,
                children: [
                  {
                    id: "inteligencia-telecom-tecnicos-acessos",
                    label: "Acessos",
                    href: "/inteligencia/telecom/tecnicos/acessos",
                    icon: DoorOpen
                  },
                  {
                    id: "inteligencia-telecom-tecnicos-historico",
                    label: "Histórico de Acessos",
                    href: "/inteligencia/telecom/tecnicos/historico",
                    icon: Clock
                  }
                ]
          },
          {
            id: "inteligencia-telecom-manutencao",
                label: "Manutenções",
                href: "/inteligencia/telecom/manutencao",
                icon: MonitorCog,
                children: [
                  {
                    id: "inteligencia-telecom-manutencao-relatorios",
                    label: "Relatórios de manutenção",
                    href: "/inteligencia/telecom/manutencao/relatorios",
                    icon: LaptopMinimalCheck
                  },
                   {
                    id: "inteligencia-telecom-manutencao-tecnicos",
                    label: "Técnicos de manutenções",
                    href: "/inteligencia/telecom/manutencao/tecnicos",
                    icon: Contact
                  },
                  {
                    id: "inteligencia-telecom-manutencao-configuracoes",
                    label: "Configurações",
                    href: "/inteligencia/telecom/manutencao/configuracao",
                    icon: Settings2
                  },
                ]
          },
          {
            id: "inteligencia-telecom-plantao",
            label: "Plantão",
            href: "/inteligencia/telecom/plantao",
            icon: Clock,
            children: [
              {
                id: "inteligencia-telecom-plantao-atual",
                label: "Plantão Atual",
                href: "/inteligencia/telecom/plantao/atual",
                icon: ClipboardCheck
              },
              {
                id: "inteligencia-telecom-plantao-octadesk",
                label: "Octadesk",
                href: "/inteligencia/telecom/plantao/octadesk",
                icon: MessageSquare
              }
            ]
          }
        ],
      },
      {
        id: "inteligencia-sindicancia",
        label: "Sindicancias",
        href: "/inteligencia/sindicancia",
        icon: HatGlasses,
        children: [
          {
            id: "inteligencia-sindicancia-nova",
            label: "Nova Sindicância",
            href: "/inteligencia/sindicancia/nova",
            icon: FilePlus,
          },
          {
            id: "inteligencia-sindicancia-tratar",
            label: "Tratar Sindicâncias",
            href: "/inteligencia/sindicancia/tratar",
            icon: FileSearchCorner
          },
          {
            id: "inteligencia-sindicancia-metas",
            label: "Metas",
            href: "/inteligencia/sindicancia/metas",
            icon: Target,
          },
          {
            id: "inteligencia-sindicancia-integracao",
            label: "Integração (SCi2)",
            href: "/inteligencia/sindicancia/integracao",
            icon: BoxesLinked
          },
          {
            id: "inteligencia-sindicancia-configuracao",
            label: "Configurações",
            href: "/inteligencia/sindicancia/configuracao",
            icon: Settings2
          },
        ]
      },
      {
        id: "inteligencia-financeiro",
        label: "Financeiro",
        href: "/inteligencia/financeiro",
        icon: Coins,
        children: [
          {
            id: "inteligencia-financeiro-lancamentos",
            label: "Lançamentos",
            href: "/inteligencia/financeiro/lancamentos",
            icon: Wallet,
          },
          {
            id: "inteligencia-financeiro-faturamento",
            label: "Faturamento",
            href: "/inteligencia/financeiro/faturamento",
            icon: Receipt,
          },
        ],
      },
    ],
  },
  
  {
    id: "escalas",
    label: "Escalas",
    href: "/escalas",
    icon: CalendarRange,
    color: "zinc",
    activeClass:
      "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs",
    hoverClass:
      "hover:bg-zinc-200/70 hover:text-zinc-900 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100",
    iconColorClass: "text-zinc-600 dark:text-zinc-400",
    dotClass: "bg-zinc-500",
    children: [
      {
        id: "escalas-minha-escala",
        label: "Minha Escala",
        href: "/escalas/minha-escala",
        icon: CalendarDays,
      },
      {
        id: "escalas-aprovar-trocas",
        label: "Aprovar Trocas",
        href: "/escalas/aprovar-trocas",
        icon: ArrowLeftRight,
      },
    ],
  },
  
  {
    id: "recrutamento",
    label: "Recrutamento",
    href: "/recrutamento",
    icon: UserSearch,
    color: "zinc",
    activeClass:
      "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs",
    hoverClass:
      "hover:bg-zinc-200/70 hover:text-zinc-900 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100",
    iconColorClass: "text-zinc-600 dark:text-zinc-400",
    dotClass: "bg-zinc-500",
    children: [
      {
        id: "recrutamento-agentes",
        label: "Agentes",
        href: "/recrutamento/agentes",
        icon: UserCheck,
      },
      {
        id: "recrutamento-recrutamento-agentes",
        label: "Recrutamento de Agentes",
        href: "/recrutamento/recrutamento-agentes",
        icon: ClipboardCheck,
      },
      {
        id: "recrutamento-rating",
        label: "Rating",
        href: "/recrutamento/rating",
        icon: Star,
      },
    ],
  },
  {
    id: "tickets",
    label: "Tickets",
    href: "/tickets",
    icon: Ticket,
    color: "zinc",
    activeClass:
      "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs",
    hoverClass:
      "hover:bg-zinc-200/70 hover:text-zinc-900 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100",
    iconColorClass: "text-zinc-600 dark:text-zinc-400",
    dotClass: "bg-zinc-500",
    children: [
      {
        id: "tickets-cliente-nova",
        label: "Nova Solicitação",
        href: "/tickets/cliente/nova",
        icon: FilePlus2,
      },
      {
        id: "tickets-interno-tratativas",
        label: "Tratativas",
        href: "/tickets/interno/tratativas",
        icon: ClipboardListIcon,
      },
    ],
  },
  {
    id: "rh",
    label: "RH",
    href: "/rh",
    icon: UserGroup,
    color: "zinc",
    activeClass:
      "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs",
    hoverClass:
      "hover:bg-zinc-200/70 hover:text-zinc-900 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100",
    iconColorClass: "text-zinc-600 dark:text-zinc-400",
    dotClass: "bg-zinc-500",
    children: [
      {
        id: "rh-schedule",
        label: "Escala da Operação",
        href: "/rh/schedule",
        icon: CalendarArrowRight,
      },
      {
        id: "tickets-cliente-historico",
        label: "Histórico",
        href: "/rh/historico-trocas",
        icon: CalendarClock,
      },
      
    ],
  },
  {
    id: "webmonitoramento",
    label: "Webmonitoramento",
    href: "/webmonitoramento",
    icon: Radio,
    color: "white",
    color: "white",
    activeClass:
      "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs",
    hoverClass:
      "hover:bg-zinc-200/70 hover:text-zinc-900 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100",
    iconColorClass: "text-zinc-600 dark:text-zinc-400",
    dotClass: "bg-zinc-500",
    children: [
      {
        id: "webmonitoramento-configuracao",
        label: "Configurar",
        href: "/webmonitoramento/configuracao",
        icon: Settings2
      },
      {
        id: "webmonitoramento-dashboards",
        label: "Dashboards",
        href: "/webmonitoramento/dashboards",
        icon: Gauge
      },
      {
        id: "webmonitoramento-feed",
        label: "Feed",
        href: "/webmonitoramento/feed",
        icon: Newspaper
      }

      
    ]
  },
  {
    id: "planner",
    label: "Planner",
    href: "/planner",
    icon: SquareKanban,
    color: "zinc",
    activeClass:
      "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs",
    hoverClass:
      "hover:bg-zinc-200/70 hover:text-zinc-900 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100",
    iconColorClass: "text-zinc-600 dark:text-zinc-400",
    dotClass: "bg-zinc-500",
  },
  {
    id: "ferramentas",
    label: "Ferramentas",
    href: "/ferramentas",
    icon: Wrench,
    color: "zinc",
    activeClass:
      "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs",
    hoverClass:
      "hover:bg-zinc-200/70 hover:text-zinc-900 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100",
    iconColorClass: "text-zinc-600 dark:text-zinc-400",
    dotClass: "bg-zinc-500",
    children: [
      {
        id: "ferramentas-sgr",
        label: "SGR",
        href: "/ferramentas/sgr",
        icon: Radar,
      },
      {
        id: "ferramentas-monta-mapas",
        label: "Monta Mapas",
        href: "/ferramentas/monta-mapas",
        icon: MapPinned,
      },
      {
        id: "ferramentas-calculadora-pr",
        label: "Calculadora PR",
        href: "/ferramentas/calculadora-pr",
        icon: Calculator,
      },
    ],
  },
  {
    id: "comercial",
    label: "Comercial",
    href: "/comercial",
    icon: Briefcase,
    color: "zinc",
    activeClass:
      "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs",
    hoverClass:
      "hover:bg-zinc-200/70 hover:text-zinc-900 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100",
    iconColorClass: "text-zinc-600 dark:text-zinc-400",
    dotClass: "bg-zinc-500",
    children: [
      {
        id: "comercial-central",
        label: "Central Comercial",
        href: "/comercial",
        icon: LayoutDashboard,
        exactMatch: true,
      },
      {
        id: "comercial-webmonitoramento",
        label: "Webmonitoramento",
        href: "/comercial/webmonitoramento",
        icon: Radio,
      },
      {
        id: "comercial-tickets",
        label: "Tickets",
        href: "/comercial/tickets",
        icon: Ticket,
      },
    ],
  },
  {
    id: "desenvolvedor",
    label: "Desenvolvedor",
    href: "/dev",
    icon: Terminal,
    color: "white",
    activeClass:
      "bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-950 shadow-xs",
    hoverClass:
      "hover:bg-zinc-200/70 hover:text-zinc-900 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100",
    iconColorClass: "text-zinc-600 dark:text-zinc-400",
    dotClass: "bg-zinc-500",
    children: [
      {
        id: "gerencia-changelogs",
        label: "Changelogs",
        href: "/dev/changelogs",
        icon: ScrollText,
      },
    ],
  },
];

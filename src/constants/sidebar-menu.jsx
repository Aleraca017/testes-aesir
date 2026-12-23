import {
  LayoutDashboard,
  Radio,
  AlertTriangle,
  Search,
  Activity,
  ShieldCog,
  ShieldCheck,
  Users,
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
      {
        id: "gerencia-usuarios",
        label: "Usuários",
        href: "/gerencia/usuarios",
        icon: Users,
        children: [
          {
            id: "gerencia-usuarios-internos",
            label: "Usuários Internos",
            href: "/gerencia/usuarios/internos",
            icon: ShieldUser,
          },
          {
            id: "gerencia-usuarios-clientes",
            label: "Usuários de Clientes",
            href: "/gerencia/usuarios/clientes",
            icon: IdCardLanyard,
          },
          {
            id: "gerencia-usuarios-prestadores",
            label: "Usuários de Prestadores",
            href: "/gerencia/usuarios/prestadores",
            icon: Binoculars,
            badge: "Em breve",
          },
          {
            id: "gerencia-usuarios-grupos-acesso",
            label: "Grupos de Acesso",
            href: "/gerencia/usuarios/grupos-acesso",
            icon: DoorClosedCog,
          },
        ],
      },
      {
        id: "gerencia-equipes",
        label: "Equipes",
        href: "/gerencia/equipes",
        icon: Network,
      },
      {
        id: "gerencia-solicitacoes",
        label: "Solicitações",
        href: "/gerencia/solicitacoes",
        icon: ClipboardList,
      },
      {
        id: "gerencia-clientes",
        label: "Clientes",
        href: "/gerencia/clientes",
        icon: Building,
      },
      {
        id: "gerencia-escalas",
        label: "Escalas",
        href: "/gerencia/escalas",
        icon: CalendarRange,
      },
      {
        id: "gerencia-valores",
        label: "Valores",
        href: "/gerencia/valores",
        icon: Coins,
      },
      {
        id: "gerencia-dop",
        label: "DOP",
        href: "/gerencia/dop",
        icon: Radio,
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
                    label: "Odeen",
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

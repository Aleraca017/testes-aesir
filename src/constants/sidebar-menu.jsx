import {
  LayoutDashboard,
  Radio,
  AlertTriangle,
  Search,
  Activity,
  ShieldCog,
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
  Ticket,
  FilePlus2,
  History,
  ClipboardList as ClipboardListIcon,
} from "lucide-react";

export const SIDEBAR_MENU = [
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
        id: "tickets-cliente-historico",
        label: "Histórico",
        href: "/tickets/cliente/historico",
        icon: History,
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

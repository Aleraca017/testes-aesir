import { NotFoundView } from "@/components/not-found-view";

export const metadata = {
  title: "404 - Página não encontrada | AESIR",
  description:
    "A rota solicitada não foi encontrada no sistema AESIR - Odeen Company.",
};

export default function NotFound() {
  return <NotFoundView variant="standalone" />;
}

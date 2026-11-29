import { getRouteApi, useNavigate } from "@tanstack/react-router"
import { Skeleton } from "@/components/States"
import { AgendaWorkspace } from "@/features/agenda"
import { useActiveBook, useBooks } from "@/features/books"

const route = getRouteApi("/_tabs/agenda")
export function AgendaPage() {
  const navigate = useNavigate({ from: "/agenda" })
  const search = route.useSearch()
  const active = useActiveBook()
  const book = useBooks().data?.find((b) => b.id === search.buku) ?? active
  return book ? (
    <AgendaWorkspace
      key={book.id}
      bookId={book.id}
      bookName={book.name}
      date={search.tanggal}
      filter={search.status ?? "active"}
      onDateChange={(tanggal) => void navigate({ search: { ...search, tanggal } })}
      onFilterChange={(status) => void navigate({ search: { ...search, status } })}
      onBack={() => void navigate({ to: "/" })}
      onSettings={() => void navigate({ to: "/lainnya/pengaturan" })}
    />
  ) : (
    <Skeleton rows={3} />
  )
}

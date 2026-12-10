import { Suspense } from "react"

// Pages here read the container id at runtime (useParams), so they stream in behind this boundary.
export default function ContainerLayout({ children }: LayoutProps<"/c/[id]">) {
  return <Suspense fallback={<p className="p-6 text-center text-sm text-muted-foreground">Loading…</p>}>{children}</Suspense>
}

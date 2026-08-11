/** Keep print HTML out of long CDN caches (same redeploy ChunkLoadError risk). */
export const dynamic = 'force-dynamic'
export const revalidate = 0

export default function PrintLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return children
}

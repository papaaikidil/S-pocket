import { Component, type ReactNode } from 'react'
import { TriangleAlert } from 'lucide-react'
import { EmptyState } from '../ui/States'
import { Button } from '../ui/Button'

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    console.error('S-pocket error:', error)
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="grid min-h-dvh place-items-center bg-bg p-6">
        <EmptyState icon={TriangleAlert} title="Terjadi kesalahan" text="Maaf, ada yang tidak beres. Data kamu aman. Coba muat ulang halaman." action={<Button onClick={() => window.location.reload()}>Muat Ulang</Button>} />
      </div>
    )
  }
}

import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from "react"
import { formatSummary } from "@harbor/domain"

const AccountsPage = lazy(() => import("accounts/Page"))
const AdsPage = lazy(() => import("ads/Page"))

type PageName = "accounts" | "ads"

function readPage(): PageName {
  return window.location.hash.startsWith("#/ads") ? "ads" : "accounts"
}

class PageBoundary extends Component<{ label: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return <p className="status">{this.props.label} is unavailable.</p>
    }
    return this.props.children
  }
}

export function App() {
  const [page, setPage] = useState<PageName>(readPage)
  const [summary, setSummary] = useState("Loading summary…")
  const [footer, setFooter] = useState("Accounts local · Ads local")

  useEffect(() => {
    const onHash = () => setPage(readPage())
    window.addEventListener("hashchange", onHash)
    return () => window.removeEventListener("hashchange", onHash)
  }, [])

  useEffect(() => {
    let cancelled = false
    Promise.all([import("accounts/summary"), import("ads/summary")])
      .then(([accounts, ads]) => {
        if (cancelled) {
          return
        }
        setSummary(formatSummary(accounts.inMarketCount, ads.reachPercent))
        setFooter(`Accounts ${accounts.buildId} · Ads ${ads.buildId}`)
      })
      .catch(() => {
        if (!cancelled) {
          setSummary("Summary unavailable.")
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="harbor">
      <header className="harbor-bar">
        <p className="harbor-mark">Harbor</p>
        <p className="harbor-summary">{summary}</p>
        <nav className="harbor-nav">
          <a href="#/accounts" aria-current={page === "accounts" ? "page" : undefined}>
            Accounts
          </a>
          <a href="#/ads" aria-current={page === "ads" ? "page" : undefined}>
            Ads
          </a>
        </nav>
      </header>
      <main className="harbor-main">
        <PageBoundary key={page} label={page === "ads" ? "Ads" : "Accounts"}>
          <Suspense fallback={<p className="status">Loading page…</p>}>
            {page === "ads" ? <AdsPage /> : <AccountsPage />}
          </Suspense>
        </PageBoundary>
      </main>
      <footer className="harbor-footer">{footer}</footer>
    </div>
  )
}

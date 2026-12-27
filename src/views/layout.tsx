import type { Child } from 'hono/jsx'
import { subjects, type Subject } from '../corpus/catalog'

type Page = 'home' | 'afternoon' | 'study' | 'catalog' | 'progress' | 'contents' | 'words'

type LayoutProps = {
  title: string
  active?: Page
  subject?: Subject
  stylesheets?: string[]
  children: Child
}

export function Layout({ title, active, subject = 'A-1', stylesheets, children }: LayoutProps) {
  const links = [
    { href: '/', label: 'ホーム', page: 'home' },
    { href: '/study', label: '午前演習', page: 'study' },
    { href: '/afternoon', label: '午後演習', page: 'afternoon' },
    { href: '/words', label: '単語帳', page: 'words' },
    { href: '/contents', label: 'コンテンツ', page: 'contents' },
    { href: `/catalog?subject=${subjects[subject].slug}`, label: '年度・期', page: 'catalog' },
    { href: `/progress?subject=${subjects[subject].slug}`, label: '学習記録', page: 'progress' },
  ]
  return (
    <html lang="ja">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#f2f5f9" />
        <meta name="apple-mobile-web-app-title" content="支援士演習" />
        <title>{title} | 支援士 過去問演習</title>
        <link rel="manifest" href="/manifest.webmanifest" crossorigin="use-credentials" />
        <link rel="apple-touch-icon" sizes="180x180" href="/icons/sc-180.png" />
        <link rel="icon" type="image/png" sizes="192x192" href="/icons/sc-192.png" />
        <link rel="stylesheet" href="/styles.css" />
        {active === 'study' && <link rel="stylesheet" href="/chat.css" />}
        {stylesheets?.map(href => <link rel="stylesheet" href={href} />)}
      </head>
      <body>
        <a class="skip" href="#main">メインコンテンツへ</a>
        <header class="topbar">
          <div class="topbar-inner">
            <div class="topbar-brand">
              <a class="brand" href="/"><span class="brand-icon" aria-hidden="true">SC</span><span>支援士 過去問演習</span></a>
              <a class="usage-link" href={`/progress?subject=${subjects[subject].slug}#ai-costs`}
                title="AIの利用料金を確認" aria-label="AIの利用料金を確認">
                <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"
                  stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M15 8.5h-4.2a1.75 1.75 0 0 0 0 3.5h2.4a1.75 1.75 0 0 1 0 3.5H9M12 6.5v2m0 7v2" />
                </svg>
              </a>
            </div>
            <nav class="topnav" aria-label="メインメニュー">
              {links.map(({ href, label, page }) => (
                <a key={page} href={href} aria-current={page === active ? 'page' : undefined}>{label}</a>
              ))}
            </nav>
          </div>
        </header>
        <main id="main" class="shell">{children}</main>
      </body>
    </html>
  )
}

export function ErrorPage({ title, message }: { title: string; message: string }) {
  return <Layout title={title}>
    <section class="panel empty">
      <h1>{title}</h1>
      <p>{message}</p>
      <a class="button" href="/">ホームに戻る</a>
    </section>
  </Layout>
}

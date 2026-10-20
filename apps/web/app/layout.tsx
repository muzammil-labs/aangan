import type { Metadata, Viewport } from 'next'
import { DM_Serif_Display, Noto_Sans_Telugu, Plus_Jakarta_Sans } from 'next/font/google'
import { appUrl } from '@aangan/config'
import './globals.css'

const jakarta = Plus_Jakarta_Sans({
  variable: '--font-jakarta',
  subsets: ['latin'],
})

// Telugu script. Not preloaded: the browser fetches it only when Telugu text is on the page.
const telugu = Noto_Sans_Telugu({
  variable: '--font-telugu',
  subsets: ['telugu'],
  preload: false,
})

// Editorial display face for marketing headlines only (docs/brand-guidelines.md §2); the app uses Jakarta.
const dmSerif = DM_Serif_Display({
  variable: '--font-dm-serif',
  weight: '400',
  style: ['normal', 'italic'],
  subsets: ['latin'],
})

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: {
    default: 'Aangan — Your society, run transparently',
    template: '%s · Aangan',
  },
  description:
    'Complaints fixed, dues collected and money accounted for. Society management for gated communities and apartments, built in Hyderabad.',
}

export const viewport: Viewport = {
  themeColor: '#FFFFFF',
  colorScheme: 'light',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className={`${jakarta.variable} ${telugu.variable} ${dmSerif.variable}`} suppressHydrationWarning>
      <body className="font-sans antialiased">
        {/* Light is the default; apply a saved "dark" choice (user menu) before first paint. Kept in the body, not an
            explicit <head>, so a host that injects a comment into <head> can't break hydration. */}
        <script
          dangerouslySetInnerHTML={{
            __html: "try{if(localStorage.getItem('aangan-theme')==='dark')document.documentElement.dataset.theme='dark'}catch(e){}",
          }}
        />
        {children}
      </body>
    </html>
  )
}

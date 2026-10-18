import type { Metadata } from 'next'
import { Cormorant_Garamond, DM_Sans, JetBrains_Mono } from 'next/font/google'
import 'leaflet/dist/leaflet.css'
import 'leaflet.markercluster/dist/MarkerCluster.css'
import 'leaflet.markercluster/dist/MarkerCluster.Default.css'
import './civic.css'
import { ReportProvider } from '@/lib/civic/report-context'
import { ToastProvider } from '@/components/civic/toast'
import { ErrorBoundary } from '@/components/civic/error-boundary'
import { OfflineBanner } from '@/components/civic/offline-banner'

// Civic Mode keeps the original CivicPulse identity; `.civic-root` (civic.css) maps these fonts and its palette onto the theme variables.

const cormorant = Cormorant_Garamond({
  variable: '--font-cormorant',
  weight: ['300', '400', '500'],
  style: ['normal', 'italic'],
  subsets: ['latin'],
})

const dmSans = DM_Sans({
  variable: '--font-dm-sans',
  subsets: ['latin'],
})

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-jetbrains',
  subsets: ['latin'],
})

export const metadata: Metadata = {
  title: {
    absolute: 'CivicPulse — Report it. Watch it act.',
    template: '%s · CivicPulse',
  },
  description:
    "CivicPulse turns a photo and a location into a routed civic report. Built for India's communities.",
}

export default function CivicLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <div className={`civic-root ${cormorant.variable} ${dmSans.variable} ${jetbrainsMono.variable} font-sans antialiased`}>
      <OfflineBanner />
      <ErrorBoundary>
        <ReportProvider>
          <ToastProvider>
            <div className="page-enter">{children}</div>
          </ToastProvider>
        </ReportProvider>
      </ErrorBoundary>
    </div>
  )
}

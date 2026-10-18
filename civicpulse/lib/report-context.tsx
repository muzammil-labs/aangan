"use client"

import React, { createContext, useContext, useSyncExternalStore } from 'react'

export type ReportSeverity = 'low' | 'medium' | 'high'

export function severityLabel(n: number): ReportSeverity {
  if (n <= 2) return 'low'
  if (n === 3) return 'medium'
  return 'high'
}

export type Report = {
  id: string
  lat: number
  lon: number
  category: 'pothole' | 'water_leakage' | 'streetlight' | 'waste_management' | 'other'
  description: string
  severity: ReportSeverity
  department: string
  timeAgo: string
  report: string
  status: 'reported' | 'acknowledged' | 'verified' | 'in_progress' | 'resolved'
  createdAt: string
  resolutionTimeEstimate?: string
}

type ReportComment = { id: string; text: string; createdAt: string }
type CommentMap = Record<string, ReportComment[]>

type ReportContextValue = {
  confirmedReports: Report[]
  addConfirmedReport: (report: Report) => void
  reportCount: number
  comments: CommentMap
  addComment: (reportId: string, text: string) => void
}

const ReportContext = createContext<ReportContextValue | null>(null)

const STORAGE_KEY = 'civicpulse_confirmed_reports'
const COMMENTS_STORAGE_KEY = 'civicpulse_comments'
const BASE_REPORT_COUNT = 1240

/**
 * A value persisted in localStorage, read through useSyncExternalStore. The server
 * snapshot is always `fallback`, so SSR and hydration render the empty state and the
 * client re-renders with the saved value right after hydrating.
 */
function createStoredValue<T>(key: string, fallback: T, isValid: (value: unknown) => value is T, label: string) {
  let value: T | undefined
  const listeners = new Set<() => void>()

  const read = (): T => {
    if (value === undefined) {
      value = fallback
      try {
        const raw = localStorage.getItem(key)
        if (raw) {
          const parsed: unknown = JSON.parse(raw)
          if (isValid(parsed)) value = parsed
        }
      } catch (e) {
        console.warn('[report-context] failed to load saved data', e)
      }
    }
    return value
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot: read,
    getServerSnapshot: () => fallback,
    update(updater: (prev: T) => T) {
      value = updater(read())
      try {
        localStorage.setItem(key, JSON.stringify(value))
      } catch (e) {
        console.warn(`[report-context] failed to save ${label}`, e)
      }
      listeners.forEach((listener) => listener())
    },
  }
}

const EMPTY_REPORTS: Report[] = []
const EMPTY_COMMENTS: CommentMap = {}

const reportsStore = createStoredValue(
  STORAGE_KEY,
  EMPTY_REPORTS,
  (value): value is Report[] => Array.isArray(value),
  'reports',
)

const commentsStore = createStoredValue(
  COMMENTS_STORAGE_KEY,
  EMPTY_COMMENTS,
  (value): value is CommentMap => typeof value === 'object' && value !== null && !Array.isArray(value),
  'comments',
)

export function ReportProvider({ children }: { children: React.ReactNode }) {
  const confirmedReports = useSyncExternalStore(
    reportsStore.subscribe,
    reportsStore.getSnapshot,
    reportsStore.getServerSnapshot,
  )
  const comments = useSyncExternalStore(
    commentsStore.subscribe,
    commentsStore.getSnapshot,
    commentsStore.getServerSnapshot,
  )
  const reportCount = BASE_REPORT_COUNT + confirmedReports.length

  const addConfirmedReport = (report: Report) => {
    reportsStore.update((prev) => [...prev, report])
  }

  const addComment = (reportId: string, text: string) => {
    commentsStore.update((prev) => {
      const existing = prev[reportId] || []
      return {
        ...prev,
        [reportId]: [
          ...existing,
          { id: crypto.randomUUID(), text, createdAt: new Date().toISOString() },
        ],
      }
    })
  }

  return (
    <ReportContext.Provider value={{ confirmedReports, addConfirmedReport, reportCount, comments, addComment }}>
      {children}
    </ReportContext.Provider>
  )
}

export function useReports() {
  const context = useContext(ReportContext)
  if (!context) {
    throw new Error('useReports must be used within a ReportProvider')
  }
  return context
}

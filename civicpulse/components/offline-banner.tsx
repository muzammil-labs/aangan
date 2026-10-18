"use client"
import { useSyncExternalStore } from "react"
import { motion, AnimatePresence } from "framer-motion"

function subscribeToConnectivity(onChange: () => void) {
  window.addEventListener("offline", onChange)
  window.addEventListener("online", onChange)
  return () => {
    window.removeEventListener("offline", onChange)
    window.removeEventListener("online", onChange)
  }
}

export function OfflineBanner() {
  const isOffline = useSyncExternalStore(
    subscribeToConnectivity,
    () => !navigator.onLine,
    () => false,
  )

  return (
    <AnimatePresence>
      {isOffline && (
        <motion.div
          initial={{ y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -40, opacity: 0 }}
          className="fixed top-0 left-0 right-0 z-[10000] bg-[#E8957A] text-white text-center text-sm font-mono py-2"
        >
          ⚠ You&apos;re offline — analysis and map sync will resume when reconnected
        </motion.div>
      )}
    </AnimatePresence>
  )
}

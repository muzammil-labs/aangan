"use client";

import { useEffect } from "react";

const PARAMS = ["token_hash", "type", "code"];

/**
 * Removes one-time login parameters from the address bar right after sign-in. The server already drops
 * them in its redirect, but some hosts re-attach the incoming query string; this guarantees a used token
 * never lingers in the URL, history or a copied link. Renders nothing.
 */
export function StripAuthParams() {
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!PARAMS.some((p) => url.searchParams.has(p))) return;
    PARAMS.forEach((p) => url.searchParams.delete(p));
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }, []);
  return null;
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function useApiData<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const requestSequence = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++requestSequence.current;
    try {
      setError(null);
      const response = await fetch(url, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Request failed.");
      if (request !== requestSequence.current) return;
      setData(payload as T);
    } catch (reason) {
      if (request !== requestSequence.current) return;
      setError(reason instanceof Error ? reason.message : "Request failed.");
    } finally {
      if (request === requestSequence.current) setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    queueMicrotask(() => void refresh());
    return () => {
      requestSequence.current += 1;
    };
  }, [refresh]);

  return { data, setData, error, loading, refresh };
}

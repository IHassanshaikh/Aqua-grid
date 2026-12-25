"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError, apiFetch } from "@/lib/api-client";

interface ApiState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
}

export function useApi<T>(
  path: string | null,
  options?: { refreshMs?: number },
) {
  const [state, setState] = useState<ApiState<T>>({
    data: null,
    error: null,
    loading: Boolean(path),
  });
  const [tick, setTick] = useState(0);
  const hasDataRef = useRef(false);

  const reload = useCallback(() => setTick((value) => value + 1), []);

  useEffect(() => {
    if (!path) {
      hasDataRef.current = false;
      return;
    }
    let cancelled = false;
    setState((prev) => ({
      data: prev.data,
      error: null,
      loading: !hasDataRef.current,
    }));
    apiFetch<T>(path)
      .then((data) => {
        if (cancelled) return;
        hasDataRef.current = true;
        setState({ data, error: null, loading: false });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const message =
          error instanceof ApiError ? error.message : "Failed to load data";
        setState((prev) => ({
          data: prev.data,
          error: message,
          loading: false,
        }));
      });
    return () => {
      cancelled = true;
    };
  }, [path, tick]);

  useEffect(() => {
    if (!options?.refreshMs || !path) return;
    const interval = setInterval(() => {
      setTick((value) => value + 1);
    }, options.refreshMs);
    return () => clearInterval(interval);
  }, [options?.refreshMs, path]);

  if (!path) {
    return { data: null, error: null, loading: false, reload };
  }

  return { ...state, reload };
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Unexpected error";
}

export function formatError(error: unknown): string {
  return errorMessage(error);
}

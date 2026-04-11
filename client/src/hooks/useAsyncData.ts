import type { DependencyList } from "react";
import { startTransition, useEffect, useEffectEvent, useState } from "react";

import { getErrorMessage } from "../lib/format";

interface AsyncState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
}

export function useAsyncData<T>(loader: () => Promise<T>, deps: DependencyList) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<AsyncState<T>>({
    data: null,
    error: null,
    loading: true,
  });

  const run = useEffectEvent(async () => {
    setState((previous) => ({
      data: previous.data,
      error: null,
      loading: true,
    }));

    try {
      const nextData = await loader();

      setState({
        data: nextData,
        error: null,
        loading: false,
      });
    } catch (error) {
      setState((previous) => ({
        data: previous.data,
        error: getErrorMessage(error),
        loading: false,
      }));
    }
  });

  useEffect(() => {
    void run();
  }, [revision, ...deps]);

  return {
    ...state,
    reload() {
      startTransition(() => {
        setRevision((current) => current + 1);
      });
    },
  };
}


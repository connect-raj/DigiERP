'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

interface BreadcrumbContextValue {
  overrideLabel: string | null;
  setOverrideLabel: (label: string | null) => void;
}

const BreadcrumbContext = createContext<BreadcrumbContextValue>({
  overrideLabel: null,
  setOverrideLabel: () => {},
});

export function BreadcrumbProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [state, setState] = useState<{ pathname: string; label: string | null }>({
    pathname,
    label: null,
  });

  const overrideLabel = state.pathname === pathname ? state.label : null;

  const setOverrideLabel = React.useCallback(
    (label: string | null) => {
      setState({ pathname, label });
    },
    [pathname]
  );

  return (
    <BreadcrumbContext.Provider value={{ overrideLabel, setOverrideLabel }}>
      {children}
    </BreadcrumbContext.Provider>
  );
}

/**
 * Sets a human-readable final breadcrumb segment (e.g. an invoice number or
 * customer firm name) for the current detail route, replacing the generic "Details".
 */
export function useBreadcrumbLabel(label?: string | null): void {
  const { setOverrideLabel } = useContext(BreadcrumbContext);

  useEffect(() => {
    if (label) {
      setOverrideLabel(label);
    }
    return () => {
      setOverrideLabel(null);
    };
  }, [label, setOverrideLabel]);
}

export function useBreadcrumbOverride(): string | null {
  return useContext(BreadcrumbContext).overrideLabel;
}

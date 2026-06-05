"use client";

import { createContext, useContext, type ReactNode } from "react";
import type {
  PackageOperationContextValue,
  PackageOperationFeatures,
  PackageOperationMode,
} from "@/types/packages";

const PackageOperationContext = createContext<PackageOperationContextValue | null>(
  null,
);

export function resolvePackageOperationFeatures(
  mode: PackageOperationMode,
  overrides?: PackageOperationFeatures,
): Required<PackageOperationFeatures> {
  const defaults: Record<PackageOperationMode, Required<PackageOperationFeatures>> = {
    full: {
      installed: true,
      search: true,
      updates: true,
      dependencies: true,
      history: true,
      batch: true,
      stats: true,
      providerStatus: true,
      exportImport: true,
      bookmarks: true,
      pinning: true,
      installedFilter: true,
    },
    environment: {
      installed: true,
      search: true,
      updates: true,
      dependencies: false,
      history: false,
      batch: false,
      stats: false,
      providerStatus: false,
      exportImport: false,
      bookmarks: false,
      pinning: false,
      installedFilter: false,
    },
    provider: {
      installed: true,
      search: true,
      updates: true,
      dependencies: false,
      history: false,
      batch: true,
      stats: false,
      providerStatus: false,
      exportImport: false,
      bookmarks: false,
      pinning: true,
      installedFilter: true,
    },
  };

  return {
    ...defaults[mode],
    ...overrides,
  };
}

export function PackageOperationProvider({
  value,
  children,
}: {
  value: PackageOperationContextValue;
  children: ReactNode;
}) {
  return (
    <PackageOperationContext.Provider value={value}>
      {children}
    </PackageOperationContext.Provider>
  );
}

export function usePackageOperationContext() {
  const context = useContext(PackageOperationContext);
  if (!context) {
    throw new Error(
      "usePackageOperationContext must be used within PackageOperationProvider",
    );
  }
  return context;
}

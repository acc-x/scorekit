"use client";

import { createContext, useContext } from "react";

const LocalDemoContext = createContext(false);

export function LocalDemo({ children }: { children: React.ReactNode }) {
  return <LocalDemoContext.Provider value={true}>{children}</LocalDemoContext.Provider>;
}

export function useLocalDemo() {
  return useContext(LocalDemoContext);
}

"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { Catalogue } from "./model";

const empty: Catalogue = { version:"", colleges:[], options:[], cutoffs:[] };
const Data = createContext<Catalogue>(empty);
export function CatalogueProvider({ catalogue, children }: { catalogue: Catalogue; children: ReactNode }) {
  return <Data.Provider value={catalogue}>{children}</Data.Provider>;
}
export function useCatalogue() {
  const catalogue = useContext(Data);
  return useMemo(() => {
    const colleges = new Map(catalogue.colleges.map(college => [college.id,college]));
    const options = new Map(catalogue.options.map(option => [option.id,option]));
    return { catalogue, officialMode:Boolean(catalogue.version), findCollege:(id:string) => colleges.get(id), findOption:(id:string) => options.get(id) };
  },[catalogue]);
}

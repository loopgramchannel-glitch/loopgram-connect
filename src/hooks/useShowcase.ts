import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";

type Showcase = { topIds: string[] };
const AUTO: Showcase = { topIds: [] };

/** Owner's Explore Top 10 picks. null while loading; falls back to automatic after 2.5s. */
export function useShowcase(): Showcase | null {
  const { settings } = useAuth();
  const [late, setLate] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLate(true), 2500);
    return () => clearTimeout(t);
  }, []);
  if (settings)
    return {
      topIds: settings.topIds ?? [],
    };
  return late ? AUTO : null;
}

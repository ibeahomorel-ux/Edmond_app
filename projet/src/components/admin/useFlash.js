import { useEffect, useRef, useState } from "react";

/* Repère les lignes modifiées d'une liste (par id) pour les surligner 1 s : ni au premier chargement, ni pour les lignes inchangées.
   Les lignes AJOUTÉES s'animent déjà d'elles-mêmes à leur apparition. */
export function useFlash(list) {
  const prev = useRef(null), [ids, setIds] = useState(() => new Set());
  useEffect(() => {
    if (!list) return;
    const now = new Map(list.map((x) => [x.id, JSON.stringify(x)]));
    if (prev.current) {
      const ch = [...now].filter(([id, v]) => prev.current.has(id) && prev.current.get(id) !== v).map(([id]) => id);
      if (ch.length) { setIds(new Set(ch)); const t = setTimeout(() => setIds(new Set()), 1200); prev.current = now; return () => clearTimeout(t); }
    }
    prev.current = now;
  }, [list]);
  return ids;
}

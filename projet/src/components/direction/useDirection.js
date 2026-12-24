import { useCallback, useEffect, useRef, useState } from "react";
import { tableauDeBord } from "../../services/directionApi";
import { validerFiltres } from "./meta";

/* Charge le tableau de bord à chaque changement de filtre.
   - `loading` : premier chargement (squelettes) ; `refreshing` : rechargement après un filtre (contenu atténué)
   - une réponse tardive d'un ancien filtre est ignorée */
export function useDirection(filtres) {
  const [data, setData] = useState(null), [error, setError] = useState(""), [refreshing, setRefreshing] = useState(false);
  const [tick, setTick] = useState(0), seq = useRef(0);
  const invalid = validerFiltres(filtres);
  const { espace, periode, du, au } = filtres;

  useEffect(() => {
    if (invalid) return undefined;
    const my = ++seq.current; setError(""); setRefreshing(true);
    tableauDeBord({ espace, periode, du, au })
      .then((d) => { if (my === seq.current) { setData(d); setRefreshing(false); } })
      .catch((e) => { if (my === seq.current) { setError(e.message); setRefreshing(false); } });
    return () => { seq.current++; };
  }, [espace, periode, du, au, invalid, tick]);

  const reload = useCallback(() => { setData(null); setTick((t) => t + 1); }, []);
  return { data, error, invalid, loading: !data && !error && !invalid, refreshing, reload };
}

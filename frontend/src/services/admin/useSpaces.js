import { useEffect, useState } from "react";
import { espaces } from "./api";

/* Liste des espaces (route publique) pour l’écran d’administration */
export function useSpacesAdmin() {
  const [list, setList] = useState([]);
  useEffect(() => {
    let alive = true;
    espaces()
      .then((res) => { if (alive) setList(res); })
      .catch(() => { if (alive) setList([]); });
    return () => { alive = false; };
  }, []);
  return list;
}

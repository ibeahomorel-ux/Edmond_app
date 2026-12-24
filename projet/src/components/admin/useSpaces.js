import { useEffect, useState } from "react";
import { espaces } from "../../services/adminApi";

/* Liste des espaces (route publique) pour l’écran d’administration */
export function useSpacesAdmin() {
  const [list, setList] = useState([]);
  useEffect(() => { espaces().then(setList).catch(() => setList([])); }, []);
  return list;
}

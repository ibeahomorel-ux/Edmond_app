import { useLayoutEffect, useRef } from "react";
import { tween } from "../utils";

/* Nombre animé (compte jusqu’à la valeur). `tag` = élément rendu (span, b…) ; `bump` = petit rebond du conteneur. */
export default function Counter({ value, suffix = "", bump = true, tag: Tag = "span", ...rest }) {
  const ref = useRef(null);
  useLayoutEffect(() => { tween(ref.current, value, suffix, bump); }, [value, suffix, bump]);
  return <Tag ref={ref} {...rest} />;
}

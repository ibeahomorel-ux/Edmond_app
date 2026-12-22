/* Lignes grises avec reflet, affichées pendant le chargement d'un tableau */
export default function SkeletonRows({ widths, rows = 5 }) {
  return Array.from({ length: rows }, (_, r) => (
    <tr className="adm-sk-row" key={r} style={{ "--i": r }}>{widths.map((w, c) => <td key={c}><i className="adm-sk" style={{ width: w }} /></td>)}</tr>
  ));
}

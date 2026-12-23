import { IcSearch, IcPlus, IcMinus, IcX, IcPrev, IcNext, IcTrash, IcPrinter, ProductIcon } from "../icons";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { catalogue } from "../services/api";
import ErrorState from "./ErrorState";
import { fmt, REDUCED } from "../utils";
import Counter from "./Counter";
import { useHotel } from "../context";

const PER_PAGE = 6;
const NOM_CLIENT_RE = /^[A-Za-zÀ-ÖØ-öø-ÿŒœÆæ]+(?:[ '\u2019-][A-Za-zÀ-ÖØ-öø-ÿŒœÆæ]+)*$/;
const TELEPHONE_CG_RE = /^0[456]\d{7}$/;

const normaliserNom = (v) => String(v || "").trim().replace(/\s+/g, " ");
const validerNom = (v) => {
  const n = normaliserNom(v);
  if (!n) return { ok: false, value: "", error: "Saisissez le nom du client." };
  if (!NOM_CLIENT_RE.test(n)) {
    return {
      ok: false,
      value: n,
      error: "Le nom du client doit contenir uniquement des lettres (espaces et accents français autorisés, sans chiffres ni caractères spéciaux).",
    };
  }
  return { ok: true, value: n, error: "" };
};
const validerTelephone = (v) => {
  const raw = String(v || "").trim();
  if (!raw) return { ok: false, value: "", error: "Saisissez le numéro de téléphone du client." };
  if (/[^0-9\s]/.test(raw)) {
    return {
      ok: false,
      value: raw,
      error: "Le numéro de téléphone doit contenir uniquement des chiffres (ex. 066123456).",
    };
  }
  const normalise = raw.replace(/\s+/g, "");
  if (!TELEPHONE_CG_RE.test(normalise)) {
    return {
      ok: false,
      value: normalise,
      error: "Numéro de téléphone congolais invalide : 9 chiffres commençant par 04, 05 ou 06 (ex. 066123456).",
    };
  }
  return { ok: true, value: normalise, error: "" };
};
const SkCard = () => <article className="card sk-card" aria-hidden="true"><div className="card-img sk"></div><div className="card-body"><div><i className="sk" style={{ width: "70%" }}></i><i className="sk" style={{ width: "45%" }}></i></div><i className="sk circ"></i></div></article>;

/* Vue Facturation : catalogue (onglets, recherche, grille 6 produits, pagination) + aperçu de facture */
export default function Facturation({ space, active, cart, setCart, client, setClient, onPrint, busy }) {
  const c = space, HOTEL = useHotel();
  const [cat, setCat] = useState("Tous"), [q, setQ] = useState(""), [page, setPage] = useState(1);
  const [data, setData] = useState(null), [loading, setLoading] = useState(true), [err, setErr] = useState(""), [retry, setRetry] = useState(0);
  const [flash, setFlash] = useState(null), [msg, setMsg] = useState("");
  const gridRef = useRef(null), flashId = useRef(0);

  /* Chargement du catalogue : squelette tant que la réponse n’est pas arrivée */
  useEffect(() => {
    let alive = true;
    if (!REDUCED) setLoading(true);
    setErr("");
    catalogue(c.slug, { cat, q, page, taille: PER_PAGE }).then((d) => {
      if (!alive) return;
      setData(d); setLoading(false);
      if (d.page !== page) setPage(d.page);
    }).catch((e) => { if (alive) { setErr(e.message); setLoading(false); } });
    return () => { alive = false; };
  }, [c.slug, cat, q, page, retry]);

  /* Noms de produits : une seule ligne, la taille du texte diminue jusqu’à ce que le nom tienne (min. 9 px) */
  const fit = () => gridRef.current?.querySelectorAll(".card-name").forEach((el) => {
    el.style.fontSize = ""; let s = 13;
    while (el.scrollWidth > el.clientWidth && s > 9) { s -= .5; el.style.fontSize = s + "px"; }
  });
  useLayoutEffect(fit, [data, loading]);
  useEffect(() => { const ro = new ResizeObserver(fit); ro.observe(gridRef.current); return () => ro.disconnect(); }, []);

  /* Le message d’erreur disparaît dès que le panier change */
  useEffect(() => { setMsg(""); }, [cart]);
  useEffect(() => {
    if (!flash) return;
    const t = document.getElementById("lines");
    (t.querySelector("tr.new,tr.upd") || t.lastElementChild)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [flash]);

  const onNameChange = (e) => {
    const val = e.target.value;
    setClient({ ...client, name: val });
    const trimmed = normaliserNom(val);
    if (trimmed && !NOM_CLIENT_RE.test(trimmed)) {
      setMsg("Le nom du client doit contenir uniquement des lettres (espaces et accents français autorisés, sans chiffres ni caractères spéciaux).");
    } else {
      setMsg("");
    }
  };

  const onTelChange = (e) => {
    const val = e.target.value;
    setClient({ ...client, tel: val });
    const raw = val.trim();
    if (raw && /[^0-9\s]/.test(raw)) {
      setMsg("Le numéro de téléphone doit contenir uniquement des chiffres (ex. 066123456).");
    } else if (raw && raw.replace(/\s+/g, "").length === 9 && !TELEPHONE_CG_RE.test(raw.replace(/\s+/g, ""))) {
      setMsg("Numéro de téléphone congolais invalide : 9 chiffres commençant par 04, 05 ou 06 (ex. 066123456).");
    } else {
      setMsg("");
    }
  };

  const add = (p) => {
    setFlash({ n: p.id, k: cart[p.id] ? "upd" : "new", id: ++flashId.current });
    setCart((o) => ({ ...o, [p.id]: { id: p.id, n: p.n, p: p.p, qty: (o[p.id]?.qty || 0) + 1 } }));   // la ligne garde l’identifiant du produit (envoyé au backend)
  };
  const act = (kind, n) => {
    if (kind === "del") { setCart((o) => { const { [n]: _, ...r } = o; return r; }); return; }
    setFlash({ n, k: "upd", id: ++flashId.current });
    setCart((o) => ({ ...o, [n]: { ...o[n], qty: kind === "inc" ? Math.min(99, o[n].qty + 1) : Math.max(1, o[n].qty - 1) } }));   // borné à [1, 99] comme le backend
  };
  const rows = Object.values(cart), total = rows.reduce((s, l) => s + l.p * l.qty, 0);

  const print = () => {
    if (!rows.length) return setMsg(c.rooms ? "Ajoutez au moins une chambre à la facture." : "Ajoutez au moins un produit à la facture.");
    let name = normaliserNom(client.name);
    let tel = client.tel.trim().replace(/\s+/g, "");
    if (c.rooms) {
      const checkNom = validerNom(client.name);
      if (!checkNom.ok) { setMsg(checkNom.error); document.getElementById("c-name").focus(); return; }
      const checkTel = validerTelephone(client.tel);
      if (!checkTel.ok) { setMsg(checkTel.error); document.getElementById("c-tel").focus(); return; }
      name = checkNom.value;
      tel = checkTel.value;
      setClient({ name, tel });
    }
    setMsg(""); Promise.resolve(onPrint({ rows, name, tel })).catch((e) => setMsg(e.message));
  };

  const list = data?.items || [];
  const pages = data?.pages || 1, start = (page - 1) * PER_PAGE;
  const range = loading && !REDUCED ? "Chargement…" : data?.total ? `Affichage : ${start + 1} – ${start + list.length} sur ${data.total} ${c.plural}` : "Affichage : 0 produit";

  return (
    <div className="view" id="view-fact" hidden={!active}><h1 className="sr-only" id="fact-h1">Facturation – {c.label} : caisse et aperçu de facture</h1><div className="workspace">
      <section className="products-panel" aria-labelledby="catalog-title">
        <h2 className="sr-only" id="catalog-title">Catalogue des produits</h2>
        <div className="toolbar">
          <div className="tabs" id="tabs">{c.cats.map((t) => <button key={t} className={"tab" + (t === cat ? " active" : "")} onClick={() => { setCat(t); setPage(1); }}>{t}</button>)}</div>
          <div className="sw search-box"><IcSearch aria-hidden="true" /><input className="search" id="search" type="search" aria-label="Rechercher" placeholder={c.search} value={q} onChange={(e) => { setQ(e.target.value.toLowerCase()); setPage(1); }} /></div>
        </div>
        <div className="grid" id="grid" ref={gridRef} aria-busy={loading && !REDUCED ? "true" : undefined}>
          {loading && !REDUCED ? Array.from({ length: PER_PAGE }, (_, i) => <SkCard key={i} />)
            : list.length ? list.map((p, i) => (
              <article className="card" style={{ "--i": i }} key={p.n}>
                <div className="card-img"><span><ProductIcon name={p.n} /></span></div>
                <div className="card-body">
                  <div><div className="card-name">{p.n}</div><div className="card-price">{fmt(p.p)} FCFA</div></div>
                  <button className="add" aria-label={"Ajouter " + p.n} onClick={() => add(p)}><IcPlus aria-hidden="true" /></button>
                </div>
              </article>)) : err ? <ErrorState message={err} onRetry={() => setRetry((t) => t + 1)} /> : <p className="empty">{c.rooms ? "Aucune chambre trouvée pour cette recherche." : "Aucun produit trouvé pour cette recherche."}</p>}
        </div>
        <div className="pager">
          <span id="range">{range}</span>
          <div className="pager-ctrl">
            <button id="prev" aria-label="Page précédente" disabled={loading && !REDUCED || page <= 1} onClick={() => { setPage(page - 1); }}><IcPrev aria-hidden="true" /></button>
            <span id="page">{loading && !REDUCED ? "– / –" : `${page} / ${pages}`}</span>
            <button id="next" aria-label="Page suivante" disabled={loading && !REDUCED || page >= pages} onClick={() => { setPage(page + 1); }}><IcNext aria-hidden="true" /></button>
          </div>
        </div>
      </section>

      <aside className="invoice-panel">
        <div className="invoice-head">
          <h2>Aperçu de facture</h2>
          <button className="clear" id="clear" onClick={() => { setCart({}); setClient({ name: "", tel: "" }); }}><IcTrash aria-hidden="true" />Vider</button>
        </div>
        <div className="paper">
          <div className="paper-brand"><b>{HOTEL.nom}</b><span>{HOTEL.slogan}</span></div>
          <div className="meta">
            <div id="m-client" hidden={c.rooms}>Client : Client passage</div>
            <div className="cf" id="m-client-fields" hidden={!c.rooms}>
              <label><span>Client</span><input id="c-name" type="text" maxLength={80} placeholder="Nom complet du client" autoComplete="off" value={client.name} onChange={onNameChange} /></label>
              <label><span>Téléphone</span><input id="c-tel" type="tel" inputMode="numeric" maxLength={15} placeholder="Ex. : 066123456" autoComplete="off" value={client.tel} onChange={onTelChange} /></label>
            </div>
          </div>
          <table>
            <thead><tr><th id="th-prod">{c.rooms ? "Chambre" : "Produit"}</th><th id="th-qty">{c.qty}</th><th>Prix</th><th>Total</th><th></th></tr></thead>
            <tbody id="lines">
              {rows.length ? rows.map((l) => {
                const n = l.id, f = flash && flash.n === n ? flash : null;
                return (
                  <tr key={n + (f ? "#" + f.id : "")} className={f ? f.k : undefined}><td>{l.n}</td>
                    <td><span className="qty"><button aria-label={"Diminuer " + l.n} onClick={() => act("dec", n)}><IcMinus aria-hidden="true" /></button>{l.qty}<button aria-label={"Augmenter " + l.n} onClick={() => act("inc", n)}><IcPlus aria-hidden="true" /></button></span></td>
                    <td>{fmt(l.p)}</td><td>{fmt(l.p * l.qty)}</td>
                    <td className="act"><button className="del" aria-label={"Supprimer " + l.n} onClick={() => act("del", n)}><IcX aria-hidden="true" /></button></td></tr>);
              }) : <tr><td colSpan="5" className="empty">{c.add}</td></tr>}
            </tbody>
          </table>
          <div className="totals">
            <div className="total-ttc"><span>Total</span><Counter id="ttc" value={total} suffix=" FCFA" /></div>
          </div>
        </div>
        <div className="print-wrap"><p className="print-msg" id="print-msg" role="alert">{msg}</p><button className="print" id="print" disabled={busy} onClick={print}><IcPrinter aria-hidden="true" />Prévisualiser et imprimer</button></div>
      </aside>
    </div></div>
  );
}

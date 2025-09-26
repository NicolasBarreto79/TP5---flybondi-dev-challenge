/* VanillaJS solution for Flybondi challenge */
const $ = (sel, root=document) => root.querySelector(sel);
const $$ = (sel, root=document) => [...root.querySelectorAll(sel)];

const state = {
  dataset: [],
  routesIndex: new Map(), // key: ORG-DEST -> flights[] sorted by date asc
};

const budgetEl = $("#budget");
const budgetOut = $("#budgetOut");
const paxEl = $("#passengers");
const originEl = $("#origin");
const searchBtn = $("#searchBtn");
const resultsEl = $("#results");
const summaryEl = $("#summary");
const cardTmpl = $("#cardTmpl");

budgetEl.addEventListener("input", () => budgetOut.textContent = money(budgetEl.value));

function money(n){
  const val = Number(n);
  return new Intl.NumberFormat('es-AR', { style:'currency', currency:'USD', maximumFractionDigits: 0 }).format(val);
}
function money2(n){
  return new Intl.NumberFormat('es-AR', { style:'currency', currency:'USD' }).format(n);
}
function fmtDate(iso){
  const d = new Date(iso);
  return d.toLocaleDateString('es-AR', {weekday:'short', day:'2-digit', month:'short'});
}
function diffDays(a,b){
  const ms = (new Date(b)) - (new Date(a));
  return Math.max(0, Math.round(ms/86400000));
}

async function loadDataset(){
  const res = await fetch("dataset.json");
  state.dataset = await res.json();
  // Build origins list
  const origins = [...new Set(state.dataset.map(f=>f.origin))].sort();
  origins.forEach(o => {
    const opt = document.createElement('option');
    opt.value = o; opt.textContent = o;
    originEl.appendChild(opt);
  });
  // Build index by route and sort by date
  state.routesIndex.clear();
  for(const f of state.dataset){
    const key = `${f.origin}-${f.destination}`;
    if(!state.routesIndex.has(key)) state.routesIndex.set(key, []);
    state.routesIndex.get(key).push(f);
  }
  for(const list of state.routesIndex.values()){
    list.sort((a,b)=> new Date(a.date) - new Date(b.date));
  }
}
function findRoundTrips({budgetTotal, passengers, originFilter=""}){
  const results = [];
  // iterate routes
  for(const [key, outList] of state.routesIndex){
    const [org, dst] = key.split("-");
    if(originFilter && org !== originFilter) continue;
    const retKey = `${dst}-${org}`;
    const retList = state.routesIndex.get(retKey);
    if(!retList) continue;

    // two-pointer by dates
    let i=0, j=0;
    while(i<outList.length && j<retList.length){
      const out = outList[i], ret = retList[j];
      const outDate = new Date(out.date), retDate = new Date(ret.date);
      if(retDate <= outDate){ j++; continue; } // return must be after outbound

      // check availability and budget
      const priceTotal = (out.price + ret.price) * passengers;
      if(out.availability >= passengers && ret.availability >= passengers && priceTotal <= budgetTotal){
        results.push({
          origin: org,
          destination: dst,
          outbound: out,
          inbound: ret,
          durationDays: diffDays(out.date, ret.date),
          total: priceTotal,
          perPerson: (out.price + ret.price),
        });
      }
      // Move the cheaper next combination
      if(outDate < retDate) i++; else j++;
    }
  }
  // sort by total price
  results.sort((a,b)=> a.total - b.total || a.durationDays - b.durationDays);
  return results;
}

function renderResults(list, passengers, budget){
  resultsEl.innerHTML = "";
  const max = Math.min(60, list.length);
  summaryEl.textContent = list.length
    ? `Encontramos ${list.length} opciones dentro de ${money(budget)} para ${passengers} ${passengers>1?'personas':'persona'}. Te mostramos las ${max} más convenientes.`
    : `No encontramos combinaciones ida y vuelta dentro de ${money(budget)}. Probá subir el presupuesto o elegir "Cualquiera" en Origen.`;

  for(let i=0;i<max;i++){
    const r = list[i];
    const node = cardTmpl.content.cloneNode(true);
    $(".title", node).textContent = `${r.origin} ⇄ ${r.destination}`;
    $(".price", node).textContent = money2(r.total) + ` total`;

    const meta = $(".meta", node);
    meta.append(childKV("Salida", `${fmtDate(r.outbound.date)} · ${r.origin}→${r.destination}`));
    meta.append(childKV("Vuelta", `${fmtDate(r.inbound.date)} · ${r.destination}→${r.origin}`));
    meta.append(childKV("Duración", pluralDays(r.durationDays)));
    meta.append(childKV("Precio por persona", money2(r.perPerson)));
    meta.append(childKV("Cupos disponibles", `ida ${r.outbound.availability} · vuelta ${r.inbound.availability}`));

    const det = $(".details", node);
    det.innerHTML = `
      <p><strong>Desglose:</strong></p>
      <ul>
        <li>Ida: ${money2(r.outbound.price)} — ${r.origin}→${r.destination} (${fmtDate(r.outbound.date)})</li>
        <li>Vuelta: ${money2(r.inbound.price)} — ${r.destination}→${r.origin} (${fmtDate(r.inbound.date)})</li>
        <li><strong>Total:</strong> ${money2(r.total)} para ${passengers} ${passengers>1?'personas':'persona'}</li>
      </ul>
    `;
    resultsEl.append(node);
  }
}
function childKV(key, val){
  const li = document.createElement("li");
  const k = document.createElement("span");
  k.className="key"; k.textContent = key;
  const v = document.createElement("span");
  v.className="val"; v.textContent = val;
  li.append(k, v);
  return li;
}
function pluralDays(n){
  if(n===0) return "mismo día";
  if(n===1) return "1 día";
  return `${n} días`;
}

searchBtn.addEventListener("click", () => {
  const budget = Number(budgetEl.value);
  const pax = Number(paxEl.value);
  const origin = originEl.value || "";
  const result = findRoundTrips({budgetTotal: budget, passengers: pax, originFilter: origin});
  renderResults(result, pax, budget);
});

// keyboard submit on Enter in controls
$$(".controls input, .controls select").forEach(el=>{
  el.addEventListener("keydown", (e)=>{ if(e.key==="Enter") searchBtn.click(); });
});

// init
loadDataset().then(()=>{
  // first auto search for minimal clicks
  searchBtn.click();
});

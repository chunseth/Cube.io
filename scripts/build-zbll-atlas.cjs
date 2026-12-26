const { canonicalCube, solutionVariant } =
  require("./load-domain.cjs")("lastLayer");
const { caseFacelets, caseColors } =
  require("./load-domain.cjs")("caseDiagram");

// One reusable SVG layout keeps all 472 cases viewable from a local file.
function diagram(setup, level) {
  const state = canonicalCube(setup).asString();
  const colors = caseFacelets.map(({ index }) => {
    const hide =
      level === "family"
        ? state[index] !== "U"
        : level === "group" && [10, 19, 37, 46].includes(index);
    return "--s" + index + ":" + (hide ? "#344458" : caseColors[state[index]]);
  });
  return `<svg aria-hidden="true" viewBox="0 0 192 192" style="${colors.join(";")}"><use href="#face"/></svg>`;
}

module.exports = function atlas(catalog, report) {
  const audit = new Map(report.audit.map((r) => [r.caseId, r]));
  const total = report.audit.reduce((n, c) => n + c.results.length, 0);
  function card(c) {
    const { states, results } = audit.get(c.id);
    return `<article>
   ${diagram(c.setup, "case")}
   <h3>${c.name}</h3>
   <small>${results.length} solutions · ${states} positions checked each</small>
   <details><summary>Setup &amp; solutions</summary>
   <div><small>Setup from solved</small><p>${c.setup}</p></div>
   ${results
     .map(({ moves, before, after }) => {
       const ref = c.algorithmSources?.find((s) => s.moves === moves);
       const credit = ref ? `<a href="${ref.url}">${ref.source}</a> · ` : "";
       return `<div><small>${credit}${solutionVariant(moves)} · ${moves.split(" ").length} turns</small>
   <p><b>${before}</b> ${moves} <b>${after}</b></p></div>`;
     })
     .join("")}
   </details></article>`;
  }
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Cubing.io · ZBLL atlas</title>
<style>
body{background:#0c1420;color:#f4f7fb;font:15px/1.5 system-ui;margin:auto;max-width:1150px;padding:clamp(14px,3vw,42px)}
h1,h3,p{margin:0 0 6px}p,small{color:#b0bdcd}a,b,summary{color:#79b9ff}
nav,section{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr))}
nav{grid-template-columns:repeat(7,1fr);margin:14px 0 24px}nav.groups{grid-template-columns:repeat(auto-fit,minmax(100px,1fr))}
article,nav a{background:#162231;border:1px solid #293a4f;border-radius:16px;padding:14px;text-align:center}
nav a{padding:8px;text-decoration:none;font-weight:600;color:inherit}
nav a:hover,nav a[aria-current]{background:#203c5b;border-color:#79b9ff}
svg{width:100%;max-width:148px;display:block;margin:auto}nav svg{max-width:92px}
section{align-items:start}summary{cursor:pointer;padding:12px 0 0}
details div{text-align:left;border-top:1px solid #293a4f;margin-top:10px;padding-top:8px}
details p{color:inherit;font:15px/1.6 ui-monospace,monospace}
[hidden]{display:none}
@media(max-width:720px){nav{grid-template-columns:repeat(4,1fr)}nav.groups{grid-template-columns:repeat(3,1fr)}}
</style>
<svg style="display:none"><symbol id="face" viewBox="0 0 192 192">
<rect width="192" height="192" rx="22" fill="#101b2a"/>
${caseFacelets.map(({ index, x, y, width, height }) => `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="3" fill="var(--s${index})"/>`).join("")}
</symbol></svg>
<p><a href="images/index.html">← OLL and PLL</a> · <a href="zbll-verification.json">Replay audit</a></p>
<h1>Cubing.io · ZBLL atlas</h1>
<p>472 cases · ${total.toLocaleString("en-US")} solutions · ${report.replays.toLocaleString("en-US")} verified replays</p>
<h2>Match the yellow corners</h2>
<nav aria-label="Families">${catalog.map(({ family, groups }) => `<a data-family="${family}" href="#${family}1">${diagram(groups[0].cases[0].setup, "family")}${family}</a>`).join("")}</nav>
<h2>Compare corner colors</h2>
${catalog.map(({ family, groups }) => `<nav class="groups" aria-label="${family} groups" hidden data-set="${family}">${groups.map((g, i) => `<a href="#${family}${i + 1}">${diagram(g.cases[0].setup, "group")}${family}${i + 1}</a>`).join("")}</nav>`).join("")}
<h2>Match the side edges</h2>
<p>Use yellow on top and green in front. Blue U turns align the case or finish the solve. Turn counts exclude these adjustments.</p>
${catalog.map(({ family, groups }) => groups.map((g, i) => `<div data-group="${family}${i + 1}" hidden><h2>${family}${i + 1} · ${g.cases.length} cases</h2><section>${g.cases.map(card).join("\n")}</section></div>`).join("")).join("")}
<script>
function show(){
 const groups=[...document.querySelectorAll("[data-group]")];
 const current=groups.find(g=>g.dataset.group===location.hash.slice(1))||groups[0];
 const name=current.dataset.group;
 const family=name.slice(0,-1);
 for(const group of groups)group.hidden=group!==current;
 for(const set of document.querySelectorAll("[data-set]"))set.hidden=set.dataset.set!==family;
 for(const link of document.querySelectorAll("nav a")){
  if(link.dataset.family?link.dataset.family===family:link.hash==="#"+name)link.setAttribute("aria-current","true");
  else link.removeAttribute("aria-current");
 }
}
window.addEventListener("hashchange",show);
show();
</script></html>\n`;
};

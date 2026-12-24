// Search from solved without a source catalog or a seed algorithm list.
const Cube = require("../vendor/cubejs");
const {caseSignature,lastLayerOriented} = require("./load-domain.cjs")("lastLayer");

// Paths that place all F2L cubies and centers identically can be joined
// by reversing the second path. Only the last layer can change.
function partialKey({cp,co,ep,eo,center}){
  let key = String.fromCharCode(...center);
  for(let i=0;i<8;i++) key+=String.fromCharCode(cp[i]<4?0:3*cp[i]+co[i]);
  for(let i=0;i<12;i++) key+=String.fromCharCode(ep[i]<4?0:2*ep[i]+eo[i]);
  return key;
}
function search(faces,depth,consider){
  const seen=new Map();
  const cube=new Cube();
  const turns=[...faces].map(face=>[face,new Cube().move(face)]);
  function visit(prefix,last,n){
    if(n){
      const key=partialKey(cube);
      const paths=seen.get(key);
      if(paths){
        for(const other of paths){
          if(other.split(" ").at(-1)[0]===last) continue;
          const moves=prefix+" "+Cube.inverse(other);
          consider(moves);
          consider(Cube.inverse(moves));
        }
        paths.push(prefix);
      } else seen.set(key,[prefix]);
    }
    if(n===depth)return;
    for(const [face,turn] of turns){
      // Do not pad solutions with AUF, consecutive turns of the same
      // face or alternate orderings of independent layers.
      if(face===last || (!n && face==="U") || ["LR","DU","BF","MR","rR","rM"].includes(last+face))continue;
      for(const suffix of ["","2","'"]){
        cube.multiply(turn);
        visit((n?prefix+" ":"")+face+suffix,face,n+1);
      }
      cube.multiply(turn);
    }
  }
  visit("","",0);
}
function generate(){
  const bySignature=new Map();
  const signatures=new Map();
  const solved=new Set(["OLL:0000:0000","PLL:0123:0123"]);
  function consider(moves){
    const cube=new Cube().move(Cube.inverse(moves));
    const pll=lastLayerOriented(cube);
    const raw=pll?"P"+cube.cp.slice(0,4).join("")+cube.ep.slice(0,4).join(""):"O"+cube.co.slice(0,4).join("")+cube.eo.slice(0,4).join("");
    if(!signatures.has(raw))signatures.set(raw,caseSignature(cube,pll?"PLL":"OLL"));
    const signature=signatures.get(raw);
    if(solved.has(signature))return;
    if(!bySignature.has(signature))bySignature.set(signature,new Set());
    bySignature.get(signature).add(moves);
  }
  for(const [faces,depth] of [["RUF",8],["RUL",8],["RUD",8],["MU",6],["RUr",6],["RUf",7],["rUF",7]]){
    search(faces,depth,consider);
    const counts=[...bySignature].map(([sig,set])=>[sig,set.size]).sort((a,b)=>a[1]-b[1]);
    console.log(faces,counts.length,counts.reduce((n,c)=>n+c[1],0),counts.slice(0,9));
  }
  return bySignature;
}
generate();

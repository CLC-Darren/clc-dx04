// Only compare editable fields. Firestore timestamps and unrelated fields stay on the server.
(function(root){
  'use strict';
  const fields = ['title','due','time','tag','done'];
  const project = data => data == null ? null : Object.fromEntries(fields.map(k =>
    [k, k === 'done' ? data[k] === true : String(data[k] ?? '')]));
  const equal = (a,b) => a === b || (!!a && !!b && fields.every(k => a[k] === b[k]));
  function merge(base,local,remote) {
    if (equal(local,remote) || equal(base,local)) return {value:remote};
    if (equal(base,remote)) return {value:local};
    if (!base || !local || !remote) return {conflict:true,remote};
    const value = {...remote};
    for (const k of fields) {
      if (local[k] === base[k]) continue;
      if (remote[k] !== base[k] && remote[k] !== local[k]) return {conflict:true,remote};
      value[k] = local[k];
    }
    return {value};
  }
  // A swap is a permutation of existing single-cell app slots in one width only.
  const slots = map => Object.fromEntries(Object.entries(map || {}).filter(([id,p]) =>
    !id.startsWith('__') && p?.w===1 && p.h===1 && Number.isInteger(p.x) && Number.isInteger(p.y))
    .map(([id,p])=>[id,[p.x,p.y]]));
  const samePos = (a,b) => !!a && !!b && a[0]===b[0] && a[1]===b[1];
  function swapPlan(layout,job) {
    const width=job.width, map=width ? layout?.__byW?.[width] : layout;
    const remote=slots(map);
    const moved=Object.keys(job.local).filter(id=>!samePos(job.local[id],job.base[id]));
    if (!moved.length || moved.every(id=>samePos(remote[id],job.local[id]))) return {value:remote};
    const cells=source=>moved.map(id=>JSON.stringify(source[id])).sort().join('|');
    if ((!width && Object.keys(layout?.__byW || {}).length) ||
        moved.some(id=>!samePos(remote[id],job.base[id])) || cells(job.base)!==cells(job.local))
      return {conflict:true,remote};
    const updated={...map};
    for (const id of moved) {
      const [x,y]=job.local[id];
      updated[id]={...map[id],x,y};
    }
    const next=width ? {...layout,__byW:{...layout.__byW,[width]:updated}} : updated;
    if (width && moved.every(id=>samePos(slots(layout)[id],remote[id]))) {
      for (const id of moved) next[id]={...layout[id],x:updated[id].x,y:updated[id].y};
    }
    return {layout:next,value:slots(updated)};
  }
  async function commit(db,refs,job,stamp,guard) {
    if (job.kind==='layout') {
      if (!['phone','desktop'].includes(job.id) || !/^\d*$/.test(job.width)) throw Error('invalid layout');
      const ref=refs.layout(job.id);
      return db.runTransaction(async tx=>{
        const snap=await tx.get(ref);
        if (!guard()) throw Error('session changed');
        const result=swapPlan(snap.data()?.layout,job);
        if (result.layout) tx.update(ref,{layout:result.layout,updatedAt:stamp()});
        return result;
      });
    }
    const card = job.kind === 'card';
    const ref = card ? refs.home : refs.todos.doc(job.id);
    return db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!guard()) throw Error('session changed');
      const cards = snap.data()?.cards || [];
      const current = card ? cards.find(c => c.id === job.id && !c.hidden && c.type === job.type) : snap.data();
      const remote = project(card && current ? {title:current.title} : current);
      const result = merge(job.base,job.local,remote);
      if (result.conflict || equal(remote,result.value)) return result;
      const next = result.value;
      if (card) {
        if (!current || !next || next.title.length > 30) return {conflict:true,remote};
        tx.update(ref,{cards:cards.map(c => c === current ? {...c,title:next.title} : c),updatedAt:stamp()});
      } else if (!next) tx.delete(ref);
      else {
        if (!next.title.trim() || next.title.length > 200 || next.tag.length > 20) throw Error('invalid todo');
        const patch = {updatedAt:stamp()};
        for (const k of fields) if (next[k] !== remote?.[k]) patch[k] = next[k];
        if (next.done !== remote?.done) patch.doneAt = next.done ? stamp() : null;
        if (remote) tx.update(ref,patch);
        else tx.set(ref,{...patch,createdAt:stamp()});
      }
      return result;
    });
  }
  const api = {project,equal,merge,commit,slots,samePos,swapPlan};
  if (typeof module !== 'undefined') module.exports = api;
  else root.DeskMerge = api;
})(globalThis);

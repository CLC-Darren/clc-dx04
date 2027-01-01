const {test}=require('node:test');
const assert=require('node:assert/strict');
const {project,merge,commit}=require('../../js/desk-merge.js');
const base=project({title:'original'}), local={...base,title:'mine'};
test('disjoint changes merge, matching retries are idempotent',()=>{
  assert.deepEqual(merge(base,local,{...base,done:true}).value,{...local,done:true});
  assert.deepEqual(merge(base,local,local),{value:local});
  assert.deepEqual(merge(null,local,local),{value:local});
  assert.deepEqual(merge(base,null,null),{value:null});
});
test('edit/edit and edit/delete require a decision',()=>{
  for (const [before,next,after] of [[base,local,{...base,title:'other'}],[base,local,null],[base,null,local],[null,local,base]]) {
    assert.deepEqual(merge(before,next,after),{conflict:true,remote:after});
    assert.deepEqual(merge(after,next,after),{value:next});
  }
});
function fixture(data) {
  const calls=[];
  const refs={home:'home',todos:{doc:id=>id}};
  const db={runTransaction:fn=>fn({get:async()=>({data:()=>data}),
    update:(...a)=>calls.push(['update',...a]),set:(...a)=>calls.push(['set',...a]),delete:(...a)=>calls.push(['delete',...a])})};
  return {calls,run:(job,guard=()=>true)=>commit(db,refs,{kind:'todo',id:'item',base,local,...job},()=>123,guard)};
}
test('transaction preserves remote metadata and only writes changed fields',async()=>{
  const f=fixture({...base,tag:'server',createdAt:9});
  assert.equal((await f.run({})).value.tag,'server');
  assert.deepEqual(f.calls,[['update','item',{title:'mine',updatedAt:123}]]);
});
test('creation, completion, deletion, replay and account switch',async()=>{
  const f=fixture(undefined);
  await f.run({base:null});
  assert.deepEqual(f.calls,[['set','item',{...local,createdAt:123,updatedAt:123,doneAt:null}]]);
  const g=fixture(base);
  await g.run({local:{...base,done:true}});
  await g.run({local:null});
  await g.run({local:base});
  await assert.rejects(g.run({},()=>false));
  assert.deepEqual(g.calls,[['update','item',{done:true,doneAt:123,updatedAt:123}],['delete','item']]);
});
test('rename preserves concurrent card changes, conflicts never write',async()=>{
  const other={id:'other',title:'updated'};
  const f=fixture({cards:[other,{id:'item',type:'todo',title:'original',extra:true}]});
  await f.run({kind:'card',type:'todo'});
  assert.deepEqual(f.calls,[['update','home',{cards:[other,{id:'item',type:'todo',title:'mine',extra:true}],updatedAt:123}]]);
  const g=fixture({cards:[other]});
  assert.equal((await g.run({kind:'card',type:'todo'})).conflict,true);
  assert.deepEqual(g.calls,[]);
});
test('layout swap preserves other widths, remote moves, and widget sizes',()=>{
  const {slots,swapPlan}=require('../../js/desk-merge.js');
  const cell=x=>({x,y:1,w:1,h:1});
  const row={a:cell(0),b:cell(1),c:cell(2),todo:{...cell(5),w:2}};
  const base=slots(row);
  assert.equal(base.todo,undefined);
  const job={width:'8',base,local:{...base,a:base.b,b:base.a}};
  const server={...row,c:cell(3)};
  const layout={...server,__byW:{4:row,8:server}};
  const result=swapPlan(layout,job);
  assert.deepEqual(result.layout.__byW[8],{...server,a:cell(1),b:cell(0)});
  assert.equal(result.layout.__byW[4],row);
  assert.deepEqual(result.layout.a,cell(1));
  assert.equal(swapPlan(result.layout,job).layout,undefined);
  assert.equal(swapPlan({__byW:{8:{...row,b:cell(4)}}},job).conflict,true);
  assert.equal(swapPlan(layout,{...job,local:{...base,a:base.c}}).conflict,true);
});

import test from 'node:test'
import assert from 'node:assert/strict'
import { rankDemoRoutes } from '../src/routeLogic.js'

const routes = [
  {id:'A',minutes:15,segments:[{id:'A1'},{id:'A2'}]},
  {id:'B',minutes:10,segments:[{id:'B1'},{id:'B2'}]},
  {id:'C',minutes:18,segments:[{id:'C1'},{id:'C2'}]},
]
const ok = {model_decision:'OK to route',atypical_input:false}
const warn = {model_decision:'AVOID at night',atypical_input:false}
const data = {A:[ok,ok],B:[ok,warn],C:[ok,ok]}

test('high warning aversion favors zero-warning A over quicker B',()=>{
  const ranked=rankDemoRoutes(routes,data,0.8)
  assert.equal(ranked[0].id,'A')
  assert.equal(ranked.find(r=>r.id==='B').warningCount,1)
})
test('low warning aversion favors shorter B',()=>{
  assert.equal(rankDemoRoutes(routes,data,0)[0].id,'B')
})
test('simulated closure excludes A and recommends remaining unblocked choice',()=>{
  const ranked=rankDemoRoutes(routes,data,0.8,['A2'])
  assert.equal(ranked[0].id,'C')
  assert.equal(ranked.at(-1).id,'A')
  assert.equal(ranked.at(-1).blocked,true)
})
test('missing model inference must not produce recommendation',()=>{
  assert.throws(()=>rankDemoRoutes(routes,{A:[ok],B:[ok,warn],C:[ok,ok]},.75),/Missing complete/)
})

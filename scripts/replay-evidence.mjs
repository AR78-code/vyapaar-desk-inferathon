import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {DEMOS,initialState} from '../src/data.js';
import {analyze} from '../src/agent.js';
// This is an offline regression check over saved live responses, never an app inference mode.
for(const d of DEMOS){const saved=JSON.parse(await readFile('docs/evidence/'+d.id+'.json','utf8'));assert(saved.passed);const o=saved.order;assert(o.proof?.sourceGrounded,`${d.id}: source proof missing`);assert(o.proof.quantityConserved);assert(o.proof.integerMoney);assert(o.messages.every(m=>m.guard.passed));console.log(d.id+': saved live evidence verified');}

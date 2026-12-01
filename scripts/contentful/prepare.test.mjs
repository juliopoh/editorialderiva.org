import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare } from './prepare.mjs';
const book=(id='one',title="Poesía d'autor")=>({sys:{id,contentType:{sys:{id:'book'}}},fields:{title:{'en-US':title},price:{'en-US':10000},authors:{'en-US':['Autora']}}});
test('preserves strings, leaves stock and publication status untouched',()=>{
 const {sql,report}=prepare({assets:[],entries:[book()]});
 assert.ok(sql.includes("Poesía d''autor"));
 assert.ok(!sql.includes('stock_on_hand'));
 assert.ok(!sql.includes('published='));
 assert.ok(!sql.includes('slug=excluded.slug'));
 assert.equal(report.routes[0].legacyPathVerified,false);
});
test('rejects collisions before producing an import',()=>assert.throws(()=>prepare({assets:[],entries:[book(),book('two')]}),/duplicate slug/));
test('rejects missing assets and invalid prices',()=>{
 const entry=book(); entry.fields.image={'en-US':{sys:{id:'missing'}}};
 assert.throws(()=>prepare({assets:[],entries:[entry]}),/Missing referenced asset/);
 delete entry.fields.image; entry.fields.price={'en-US':-1};
 assert.throws(()=>prepare({assets:[],entries:[entry]}),/Invalid CLP price/);
});

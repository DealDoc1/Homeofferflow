import test from 'node:test';
import assert from 'node:assert/strict';
import {filterDocumentLibrary} from '../src/packages/document-search.mjs';
import {filterPackageHistory} from '../src/packages/package-history.mjs';
const docs = [
  {code:'TXR-1507',name:'Buyer/Tenant Representation Agreement — Short Form'},
  {code:'TXR-1501',name:'Buyer/Tenant Representation Agreement — Long Form'},
  {code:'TREC-62-0',name:'Seller Notice of Removal of Backup-Contract Contingency'},
];
test('agents can find the intended agreement with unordered words or conventional form numbers',()=>{
  for(const query of ['buyer short',' SHORT   buyer ','TXR1507','txr 1507','TXR–1507','1507'])
    assert.deepEqual(filterDocumentLibrary(docs,query),[docs[0]],query);
  for(const query of ['trec62-0','62 0 backup','backup seller'])
    assert.deepEqual(filterDocumentLibrary(docs,query),[docs[2]],query);
  assert.deepEqual(filterDocumentLibrary(docs,'buyer long'),[docs[1]]);
  assert.deepEqual(filterDocumentLibrary(docs,'buyer impossible'),[]);
  assert.deepEqual(filterDocumentLibrary(docs,'   '),docs);
  for(const query of ['---','.*','🔥'])assert.deepEqual(filterDocumentLibrary(docs,query),[]);
});
test('saved-package lookup matches accented clients, addresses, status and compact form codes without changing rows',()=>{
  const row={transaction:'buyer',clientNames:['José Muñoz'],propertyAddress:'100 Example Lane',documents:['TXR-1507'],status:'draft'};
  const rows=[row],before=JSON.stringify(rows);
  for(const query of ['munoz jose','Example José','TXR1507 munoz','draft 100']) assert.deepEqual(filterPackageHistory(rows,query),rows,query);
  assert.deepEqual(filterPackageHistory(rows,'Jose TXR1501'),[]);
  assert.deepEqual(filterPackageHistory(rows,'---'),[]);
  assert.equal(JSON.stringify(rows),before);
});

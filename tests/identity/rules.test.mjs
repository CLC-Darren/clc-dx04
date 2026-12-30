// Identity Engine: Firestore rules give every registry Superuser of this site admin reads,
// and nothing to unverified or unlisted accounts. Emulator only (demo project), never production.
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { collection, getDocs, doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';

const People = createRequire(import.meta.url)('../../shared/identity/people.v1.js');
const SITE = 'dx', PROBE = 'dx04_todos';

test('registry Superusers pass bootstrapAdmin; unverified and unlisted accounts do not', async () => {
  const env = await initializeTestEnvironment({ projectId: 'demo-identity-' + SITE, firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
  try {
    const read = (email, verified = true) => getDocs(collection(env.authenticatedContext('u-' + email, { email, email_verified: verified }).firestore(), PROBE));
    const supers = People.superusers(SITE);
    if (!supers.length) throw new Error('registry has no Superuser for ' + SITE);
    for (const email of supers) {
      await assertSucceeds(read(email));
      await assertSucceeds(read(email.toUpperCase()));
      await assertFails(read(email, false));
    }
    await assertFails(read('stranger@example.test'));
    await assertFails(getDocs(collection(env.unauthenticatedContext().firestore(), PROBE)));
  } finally { await env.cleanup(); }
});

test('Christmas delegation is event-scoped, verified, revocable and owner-managed', async () => {
  const env = await initializeTestEnvironment({ projectId: 'demo-christmas-permissions', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
  try {
    const ownerEmail=People.superusers(SITE)[0], delegate='delegate@example.test', outsider='outsider@example.test';
    const as=(email,verified=true)=>env.authenticatedContext('u-'+email,{email,email_verified:verified}).firestore();
    const owner=as(ownerEmail), admin=as(delegate), stranger=as(outsider);
    const account=(db,email=delegate)=>doc(db,'christmas2026','main','admins',email);
    const notes=db=>doc(db,'christmas2026','main','adminNotes','lineTemplate');
    await assertFails(getDoc(notes(admin)));
    await assertFails(setDoc(account(stranger,outsider),{role:'admin',active:true,name:'',updatedAt:serverTimestamp()}));
    await assertFails(setDoc(account(owner,ownerEmail),{role:'admin',active:true,name:'',updatedAt:serverTimestamp()}));
    await assertSucceeds(setDoc(account(owner),{role:'admin',active:true,name:'Test',updatedAt:serverTimestamp()}));
    await assertSucceeds(getDoc(account(admin)));
    await assertFails(getDoc(account(stranger)));
    await assertFails(getDocs(collection(admin,'christmas2026','main','admins')));
    await assertSucceeds(getDoc(notes(admin)));
    await assertFails(getDoc(notes(as(delegate,false))));
    await assertFails(getDocs(collection(admin,'dx04_todos')));
    await assertFails(setDoc(doc(admin,'admin_users',delegate),{role:'admin',active:true}));
    await assertFails(updateDoc(account(admin),{active:false,updatedAt:serverTimestamp()}));
    await assertSucceeds(updateDoc(account(owner),{active:false,updatedAt:serverTimestamp()}));
    await assertFails(getDoc(notes(admin)));
    await assertSucceeds(deleteDoc(account(owner)));
  } finally { await env.cleanup(); }
});

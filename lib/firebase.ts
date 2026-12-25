'use client';

import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export async function signInWithGoogle() {
  try {
    return await signInWithPopup(auth, googleProvider);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    const msg = (err as { message?: string })?.message ?? String(err);
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    if (typeof window !== 'undefined') {
      if (code === 'auth/unauthorized-domain') {
        window.alert(
          `Domain "${window.location.hostname}" belum ditambah dalam Firebase Authorized Domains (projek forward-rarity-465017-f4). Sila tambah domain ini di Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else if (code !== 'auth/popup-closed-by-user') {
        window.alert(`Ralat Log Masuk Google (${code || 'unknown'}): ${msg}`);
      }
    }
    console.error('Google Sign-In error:', code, msg);
    return null;
  }
}

if (typeof window !== 'undefined') {
  void getRedirectResult(auth).catch(() => {});
}

export async function logOut() {
  return signOut(auth);
}

let connectionTested = false;

export async function testConnection() {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  testConnection();
}

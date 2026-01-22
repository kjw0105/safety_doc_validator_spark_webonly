import { signInAnonymously, onAuthStateChanged } from "firebase/auth";
import { auth } from "./firebase";

export async function ensureAnonAuth(): Promise<string> {
  if (auth.currentUser) return auth.currentUser.uid;

  await signInAnonymously(auth);
  return new Promise((resolve, reject) => {
    const unsub = onAuthStateChanged(auth, (u) => {
      if (u) { unsub(); resolve(u.uid); }
    }, reject);
  });
}

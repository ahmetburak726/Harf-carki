import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyD0LGz2f1z3RZR7parRdZa_TNmmH2isPj0",
  authDomain: "harf-carki-a99dd.firebaseapp.com",
  projectId: "harf-carki-a99dd",
  storageBucket: "harf-carki-a99dd.firebasestorage.app",
  messagingSenderId: "520426470666",
  appId: "1:520426470666:web:6ed20cc0cfcb959e97cef3",
  measurementId: "G-B2QTPFKBNQ"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);

export function generateRoomCode(length = 6) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < length; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

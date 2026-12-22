import { initializeApp } from "firebase/app";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  onSnapshot
} from "firebase/firestore";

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

// 6 haneli harf+sayı karışık oda kodu üretir (0/O ve 1/I gibi karışanlar yok)
export function generateRoomCode(length = 6) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < length; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

// Yeni oda oluşturur
export async function createRoom(playerName = "Oyuncu 1") {
  const roomCode = generateRoomCode(6);
  const roomRef = doc(db, "rooms", roomCode);

  await setDoc(roomRef, {
    code: roomCode,
    status: "waiting", // waiting | playing | finished
    host: playerName,
    guest: null,
    turn: "host",
    scoreHost: 0,
    scoreGuest: 0,
    createdAt: Date.now()
  });

  return roomCode;
}

// Var olan odaya katılır
export async function joinRoom(inputCode, playerName = "Oyuncu 2") {
  const roomCode = inputCode.trim().toUpperCase();
  if (!roomCode) throw new Error("Lütfen bir oda kodu girin.");

  const roomRef = doc(db, "rooms", roomCode);
  const snap = await getDoc(roomRef);

  if (!snap.exists()) {
    throw new Error("Böyle bir oda bulunamadı!");
  }

  await updateDoc(roomRef, {
    guest: playerName,
    status: "playing"
  });

  return roomCode;
}

// Odayı canlı (gerçek zamanlı) dinler
export function listenToRoom(roomCode, callback) {
  const roomRef = doc(db, "rooms", roomCode.trim().toUpperCase());
  return onSnapshot(roomRef, (snap) => {
    if (snap.exists()) {
      callback(snap.data());
    }
  });
}

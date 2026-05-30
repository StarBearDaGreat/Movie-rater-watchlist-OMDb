import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyBCgIF7_9s3oG6MFTlbgjorFzbkAFDyvnU",
  authDomain: "movie-watch-lists-and-rater.firebaseapp.com",
  projectId: "movie-watch-lists-and-rater",
  storageBucket: "movie-watch-lists-and-rater.firebasestorage.app",
  messagingSenderId: "663184311467",
  appId: "1:663184311467:web:ef19d5b120548b877fe3ee"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

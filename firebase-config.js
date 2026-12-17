// ============================================================
// firebase-config.js — Firebase の接続先の設定
//
// Firebase コンソールで Web アプリを登録したときに表示される
// firebaseConfig をここに入れる。apiKey などは「どのプロジェクト
// か」を示す識別子で、公開されても問題ないもの。記録を守るのは
// Firestore のセキュリティルール（本人だけ読み書き可能）の方。
//
// null の間は同期機能がオフになり、今までどおりこの端末だけに
// 記録される。
// ============================================================

window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyDIwW0dJHnQbIwLNiW_osnrPuMMZ6w33no",
  authDomain: "pomodoro-timer-3995d.firebaseapp.com",
  projectId: "pomodoro-timer-3995d",
  storageBucket: "pomodoro-timer-3995d.firebasestorage.app",
  messagingSenderId: "602143167240",
  appId: "1:602143167240:web:d462675b1c281f0d3a12bd",
};

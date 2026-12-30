/**
 * Firebase Auth Client & Automatic API Token Interceptor
 * Shalah Monthly Activity Hours Reporting System (מערכת דיווח שעות של"ח)
 */
(function () {
  const FIREBASE_WEB_CONFIG = {
    projectId: 'shalah-hours-2026',
    appId: '1:342751183735:web:4246f2fd4f034b5b5a5772',
    storageBucket: 'shalah-hours-2026.firebasestorage.app',
    apiKey: 'AIzaSyC8C8f7RC_FySA8j3dCywdljVPreEimv4c',
    authDomain: 'shalah-hours-2026.firebaseapp.com',
    messagingSenderId: '342751183735'
  };

  let authInstance = null;
  let readyResolve = null;
  const readyPromise = new Promise((resolve) => {
    readyResolve = resolve;
  });

  // Never let readyPromise hang indefinitely if offline / CDN blocked
  setTimeout(() => {
    if (readyResolve) readyResolve(null);
  }, 4000);

  function initFirebase() {
    try {
      if (typeof firebase === 'undefined' || !firebase.auth) {
        console.warn('Firebase Auth SDK not loaded; running without client token signing.');
        if (readyResolve) readyResolve(null);
        return;
      }

      if (!firebase.apps || !firebase.apps.length) {
        firebase.initializeApp(FIREBASE_WEB_CONFIG);
      }

      authInstance = firebase.auth();
      authInstance.onAuthStateChanged((user) => {
        if (readyResolve) {
          readyResolve(user || null);
          readyResolve = null;
        }
      });
    } catch (err) {
      console.warn('Firebase Auth initialization warning:', err.message);
      if (readyResolve) {
        readyResolve(null);
        readyResolve = null;
      }
    }
  }

  initFirebase();

  const FirebaseAuthClient = {
    ready: readyPromise,

    async signInWithCustomToken(customToken) {
      if (!customToken || !authInstance) return null;
      try {
        const cred = await authInstance.signInWithCustomToken(customToken);
        return cred && cred.user ? cred.user : null;
      } catch (err) {
        console.error('Firebase signInWithCustomToken failed:', err);
        throw err;
      }
    },

    async getIdToken(forceRefresh = false) {
      if (!authInstance) return null;
      await readyPromise;
      const user = authInstance.currentUser;
      if (!user) return null;
      try {
        return await user.getIdToken(forceRefresh);
      } catch (err) {
        console.warn('Failed to get Firebase ID token:', err.message);
        return null;
      }
    },

    isSignedIn() {
      return Boolean(authInstance && authInstance.currentUser);
    },

    async signOut() {
      if (!authInstance) return;
      try {
        await authInstance.signOut();
      } catch (err) {
        console.warn('Firebase signOut warning:', err.message);
      }
    }
  };

  window.FirebaseAuthClient = FirebaseAuthClient;

  // Automatically attach Authorization: Bearer <Firebase ID Token> to all same-origin /api/ requests
  if (typeof window.fetch === 'function') {
    const originalFetch = window.fetch.bind(window);

    function isProtectedApiUrl(urlStr) {
      if (!urlStr) return false;
      try {
        const u = new URL(urlStr, window.location.origin);
        if (u.origin !== window.location.origin) return false;
        if (!u.pathname.startsWith('/api/')) return false;
        // Public endpoints that do not require an ID token
        if (u.pathname === '/api/auth/login') return false;
        if (u.pathname === '/api/health') return false;
        if (u.pathname.startsWith('/api/verify/')) return false;
        if (u.pathname.startsWith('/api/principal/review/')) return false;
        return true;
      } catch (e) {
        return false;
      }
    }

    window.fetch = async function (input, init) {
      const urlStr = typeof input === 'string' ? input : (input && input.url ? input.url : '');
      if (!isProtectedApiUrl(urlStr)) {
        return originalFetch(input, init);
      }

      const idToken = await FirebaseAuthClient.getIdToken(false);
      const nextInit = { ...(init || {}) };
      const headers = new Headers(nextInit.headers || (input instanceof Request ? input.headers : undefined));

      if (idToken && !headers.has('Authorization')) {
        headers.set('Authorization', 'Bearer ' + idToken);
      }
      nextInit.headers = headers;

      let response = await originalFetch(input, nextInit);

      // If token just expired, refresh once and retry
      if (response.status === 401 && FirebaseAuthClient.isSignedIn()) {
        const freshToken = await FirebaseAuthClient.getIdToken(true);
        if (freshToken) {
          headers.set('Authorization', 'Bearer ' + freshToken);
          nextInit.headers = headers;
          response = await originalFetch(input, nextInit);
        }
      }

      return response;
    };
  }
})();

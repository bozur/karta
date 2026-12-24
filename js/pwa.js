// Shared PWA & Web Push helper for КАРТА.СРБ
(function () {
  let deferredInstallPrompt = null;
  let swRegistrationPromise = null;

  function isStandalone() {
    return (
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true
    );
  }

  function isIos() {
    const ua = window.navigator.userAgent || '';
    const isAppleMobile = /iPhone|iPad|iPod/i.test(ua);
    const isIpadOsDesktopUa = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    return isAppleMobile || isIpadOsDesktopUa;
  }

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; i++) {
      outputArray[i] = rawData.charCodeAt(i);
    }
    return outputArray;
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      return Promise.resolve(null);
    }
    if (!swRegistrationPromise) {
      swRegistrationPromise = navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .catch((err) => {
          console.warn('Service Worker registration failed:', err);
          return null;
        });
    }
    return swRegistrationPromise;
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    window.dispatchEvent(new CustomEvent('karta:pwa-install-available'));
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    window.dispatchEvent(new CustomEvent('karta:pwa-installed'));
  });

  if (document.readyState === 'complete') {
    registerServiceWorker();
  } else {
    window.addEventListener('load', registerServiceWorker);
  }

  async function promptInstall() {
    if (!deferredInstallPrompt) {
      return { outcome: 'unavailable' };
    }
    deferredInstallPrompt.prompt();
    const choiceResult = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    window.dispatchEvent(new CustomEvent('karta:pwa-install-consumed', { detail: choiceResult }));
    return choiceResult;
  }

  function isPushSupported() {
    return (
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window
    );
  }

  function getNotificationPermission() {
    if (!('Notification' in window)) return 'unsupported';
    return Notification.permission;
  }

  async function getReadyRegistration() {
    if (!('serviceWorker' in navigator)) return null;
    await registerServiceWorker();
    return navigator.serviceWorker.ready;
  }

  async function getCurrentPushSubscription() {
    if (!isPushSupported()) return null;
    try {
      const registration = await getReadyRegistration();
      if (!registration) return null;
      return await registration.pushManager.getSubscription();
    } catch (err) {
      console.warn('Failed to inspect Push subscription:', err);
      return null;
    }
  }

  async function fetchPushConfig() {
    const resp = await fetch('/api/push/config', { credentials: 'same-origin' });
    if (!resp.ok) {
      throw new Error('Неуспјешно учитавање подешавања за „пуш“ обавјештења.');
    }
    return resp.json();
  }

  async function subscribePush() {
    if (!isPushSupported()) {
      throw new Error('Ваш прегледач не подржава „пуш“ обавјештења.');
    }
    if (isIos() && !isStandalone()) {
      throw new Error('На iPhone/iPad уређају прво додајте Карта.СРБ на почетни екран (Safari → Подијели → Додај на почетни екран), па затим укључите „пуш“ обавјештења.');
    }

    const config = await fetchPushConfig();
    if (!config.enabled || !config.publicKey) {
      throw new Error('„Пуш“ обавјештења тренутно нису конфигурисана на серверу.');
    }

    let permission = Notification.permission;
    if (permission === 'default') {
      permission = await Notification.requestPermission();
    }
    if (permission !== 'granted') {
      throw new Error('Дозвола за „пуш“ обавјештења није одобрена у прегледачу.');
    }

    const registration = await getReadyRegistration();
    if (!registration) {
      throw new Error('Service Worker није активан.');
    }

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(config.publicKey)
      });
    }

    const saveResp = await fetch('/api/push/subscribe', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: subscription.toJSON(),
        userAgent: navigator.userAgent || ''
      })
    });

    if (!saveResp.ok) {
      const errData = await saveResp.json().catch(() => ({}));
      throw new Error(errData.error || 'Грешка при чувању „пуш“ претплате.');
    }

    return saveResp.json();
  }

  async function unsubscribePush() {
    const subscription = await getCurrentPushSubscription();
    if (!subscription) {
      return { success: true, subscriptionCount: 0 };
    }

    const endpoint = subscription.endpoint;
    try {
      await subscription.unsubscribe();
    } catch (err) {
      console.warn('Browser unsubscribe warning:', err);
    }

    const resp = await fetch('/api/push/unsubscribe', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint })
    });

    if (!resp.ok) {
      const errData = await resp.json().catch(() => ({}));
      throw new Error(errData.error || 'Грешка при искључивању „пуш“ обавјештења.');
    }

    return resp.json();
  }

  async function sendTestPush() {
    const resp = await fetch('/api/push/test', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' }
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data.error || 'Слање пробног „пуш“ обавјештења није успјело.');
    }
    return data;
  }

  window.kartaPwa = {
    isStandalone,
    isIos,
    canPromptInstall: () => Boolean(deferredInstallPrompt),
    promptInstall,
    isPushSupported,
    getNotificationPermission,
    getCurrentPushSubscription,
    fetchPushConfig,
    subscribePush,
    unsubscribePush,
    sendTestPush
  };
})();

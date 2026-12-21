export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

declare global {
  interface Window {
    __pwaDeferredPrompt?: BeforeInstallPromptEvent | null;
  }
}

export interface BrowserEnvironmentInfo {
  isStandalone: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isInIframe: boolean;
  isInAppBrowser: boolean;
  inAppBrowserName: string | null;
}

export function detectBrowserEnvironment(): BrowserEnvironmentInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isStandalone: false,
      isIOS: false,
      isAndroid: false,
      isInIframe: false,
      isInAppBrowser: false,
      inAppBrowserName: null,
    };
  }

  const ua = navigator.userAgent || '';
  const uaLower = ua.toLowerCase();

  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  const isIOS =
    /iphone|ipad|ipod/.test(uaLower) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  const isAndroid = /android/.test(uaLower);

  let isInIframe = false;
  try {
    isInIframe = window.self !== window.top;
  } catch {
    isInIframe = true;
  }

  let inAppBrowserName: string | null = null;
  if (/whatsapp/i.test(ua)) {
    inAppBrowserName = 'WhatsApp';
  } else if (/instagram/i.test(ua)) {
    inAppBrowserName = 'Instagram';
  } else if (/fban|fbav|fb_iab|messenger/i.test(ua)) {
    inAppBrowserName = 'Facebook / Messenger';
  } else if (/tiktok|musical_ly|bytedance/i.test(ua)) {
    inAppBrowserName = 'TikTok';
  } else if (/linkedinapp/i.test(ua)) {
    inAppBrowserName = 'LinkedIn';
  } else if (/line\//i.test(ua)) {
    inAppBrowserName = 'LINE';
  } else if (/micromessenger/i.test(ua)) {
    inAppBrowserName = 'WeChat';
  } else if (/snapchat/i.test(ua)) {
    inAppBrowserName = 'Snapchat';
  } else if (isAndroid && /; wv\)/i.test(ua)) {
    inAppBrowserName = 'navegador integrado';
  } else if (
    isIOS &&
    !isStandalone &&
    /applewebkit/i.test(ua) &&
    !/safari|crios|fxios|edgios|opios/i.test(ua)
  ) {
    inAppBrowserName = 'navegador integrado';
  }

  return {
    isStandalone,
    isIOS,
    isAndroid,
    isInIframe,
    isInAppBrowser: Boolean(inAppBrowserName),
    inAppBrowserName,
  };
}

export function buildAndroidChromeIntentUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    const scheme = parsed.protocol.replace(':', '');
    const pathAndQuery = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
    return `intent://${pathAndQuery}#Intent;scheme=${scheme};package=com.android.chrome;end`;
  } catch {
    return '';
  }
}

type Listener = () => void;

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installed = false;
let initialized = false;
const listeners = new Set<Listener>();

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

export function initPWAInstallStore(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const env = detectBrowserEnvironment();
  installed = env.isStandalone;

  if (window.__pwaDeferredPrompt) {
    deferredPrompt = window.__pwaDeferredPrompt;
  }

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    const promptEvent = e as BeforeInstallPromptEvent;
    window.__pwaDeferredPrompt = promptEvent;
    deferredPrompt = promptEvent;
    emitChange();
  });

  window.addEventListener('pwa:prompt-ready', () => {
    if (window.__pwaDeferredPrompt) {
      deferredPrompt = window.__pwaDeferredPrompt;
      emitChange();
    }
  });

  const markInstalled = () => {
    installed = true;
    deferredPrompt = null;
    window.__pwaDeferredPrompt = null;
    emitChange();
  };

  window.addEventListener('appinstalled', markInstalled);
  window.addEventListener('pwa:installed', markInstalled);
}

export function subscribePWAInstallStore(listener: Listener): () => void {
  initPWAInstallStore();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPWAInstallSnapshot() {
  initPWAInstallStore();
  return {
    deferredPrompt,
    isInstallable: Boolean(deferredPrompt),
    isInstalled: installed,
  };
}

export async function triggerPWAInstallPrompt(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  initPWAInstallStore();
  const activePrompt = deferredPrompt ?? (typeof window !== 'undefined' ? window.__pwaDeferredPrompt ?? null : null);
  if (!activePrompt) return 'unavailable';

  try {
    await activePrompt.prompt();
    const { outcome } = await activePrompt.userChoice;
    // Per spec, a BeforeInstallPromptEvent can only be used once.
    deferredPrompt = null;
    if (typeof window !== 'undefined') {
      window.__pwaDeferredPrompt = null;
    }
    if (outcome === 'accepted') {
      installed = true;
    }
    emitChange();
    return outcome;
  } catch {
    deferredPrompt = null;
    if (typeof window !== 'undefined') {
      window.__pwaDeferredPrompt = null;
    }
    emitChange();
    return 'unavailable';
  }
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  detectBrowserEnvironment,
  getPWAInstallSnapshot,
  subscribePWAInstallStore,
  triggerPWAInstallPrompt,
} from '../utils/pwaInstallStore';

export function usePWAInstall() {
  const [snapshot, setSnapshot] = useState(() => getPWAInstallSnapshot());
  const env = useMemo(() => detectBrowserEnvironment(), []);

  useEffect(() => {
    setSnapshot(getPWAInstallSnapshot());
    return subscribePWAInstallStore(() => {
      setSnapshot(getPWAInstallSnapshot());
    });
  }, []);

  const install = useCallback(async () => {
    const result = await triggerPWAInstallPrompt();
    return result === 'accepted';
  }, []);

  return {
    isInstallable: snapshot.isInstallable,
    isInstalled: snapshot.isInstalled || env.isStandalone,
    isIOS: env.isIOS,
    isAndroid: env.isAndroid,
    isInIframe: env.isInIframe,
    isInAppBrowser: env.isInAppBrowser,
    inAppBrowserName: env.inAppBrowserName,
    install,
  };
}

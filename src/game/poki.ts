import type { GamePhase } from './types';

export interface PokiSDKGlobal {
  init: () => Promise<void>;
  gameLoadingFinished: () => void;
  gameplayStart: () => void;
  gameplayStop: () => void;
  commercialBreak: (onStart?: () => void) => Promise<void>;
  rewardedBreak: (onStart?: () => void) => Promise<boolean>;
}

declare global {
  interface Window {
    PokiSDK?: PokiSDKGlobal;
  }
}

export interface PokiLifecycleState {
  gameplayActive: boolean;
  adInProgress: boolean;
}

/**
 * Pure rule determining whether Poki gameplay tracking should be active.
 * Gameplay is active only during live play (not on title, pause, garage, gameover, or during ads).
 */
export function shouldGameplayBeActive(
  phase: GamePhase,
  garageOpen: boolean,
  adInProgress: boolean
): boolean {
  return phase === 'playing' && !garageOpen && !adInProgress;
}

/**
 * Pure deduplicating lifecycle controller so gameplayStart/gameplayStop
 * are never emitted twice consecutively (required by Poki QA).
 */
export function createPokiLifecycle() {
  const state: PokiLifecycleState = {
    gameplayActive: false,
    adInProgress: false,
  };

  return {
    getState(): Readonly<PokiLifecycleState> {
      return state;
    },
    transitionGameplay(shouldBeActive: boolean): 'start' | 'stop' | 'none' {
      if (shouldBeActive && !state.gameplayActive) {
        state.gameplayActive = true;
        return 'start';
      }
      if (!shouldBeActive && state.gameplayActive) {
        state.gameplayActive = false;
        return 'stop';
      }
      return 'none';
    },
    beginAd(): boolean {
      if (state.adInProgress) return false;
      state.adInProgress = true;
      return true;
    },
    endAd(): void {
      state.adInProgress = false;
    },
  };
}

const POKI_SDK_URL = 'https://game-cdn.poki.com/scripts/v2/poki-sdk.js';
const POKI_HOST_PATTERN = /(^|\.)(poki\.com|poki-gdn\.com|poki-cdn\.com)$/i;

function extractHostname(url: string): string {
  if (!url) return '';
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

/**
 * Pure check so the Poki SDK script is only fetched when running on Poki
 * (or embedded by Poki, or explicitly opted in with ?poki=1). This avoids
 * Poki's automatic "unauthorized hosting" console alert on AI Studio or
 * personal hosting sites while keeping full SDK support on Poki.
 */
export function shouldLoadPokiSdk(params: {
  hostname: string;
  referrer: string;
  search: string;
  hasGlobalSdk: boolean;
}): boolean {
  if (params.hasGlobalSdk) return true;
  if (POKI_HOST_PATTERN.test(params.hostname)) return true;
  if (POKI_HOST_PATTERN.test(extractHostname(params.referrer))) return true;
  try {
    const qs = new URLSearchParams(params.search);
    if (qs.get('poki') === '1') return true;
  } catch {
    // Ignore malformed query strings
  }
  return false;
}

const lifecycle = createPokiLifecycle();
let sdkReady = false;
let initPromise: Promise<boolean> | null = null;
let loadingFinishedSent = false;

function getSdk(): PokiSDKGlobal | null {
  if (typeof window === 'undefined') return null;
  const sdk = window.PokiSDK;
  if (!sdk || typeof sdk.init !== 'function') return null;
  return sdk;
}

function loadPokiScript(timeoutMs = 2000): Promise<PokiSDKGlobal | null> {
  const existing = getSdk();
  if (existing) return Promise.resolve(existing);
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (sdk: PokiSDKGlobal | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      resolve(sdk);
    };

    const timeoutId = window.setTimeout(() => finish(null), timeoutMs);

    const script = document.createElement('script');
    script.src = POKI_SDK_URL;
    script.async = true;
    script.onload = () => finish(getSdk());
    script.onerror = () => finish(null);
    document.head.appendChild(script);
  });
}

export function initPoki(): Promise<boolean> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    if (typeof window === 'undefined') return false;
    const shouldLoad = shouldLoadPokiSdk({
      hostname: window.location.hostname,
      referrer: typeof document !== 'undefined' ? document.referrer : '',
      search: window.location.search,
      hasGlobalSdk: Boolean(getSdk()),
    });
    if (!shouldLoad) return false;

    const sdk = await loadPokiScript();
    if (!sdk) return false;
    try {
      await sdk.init();
      sdkReady = true;
      return true;
    } catch {
      // Adblocker or unsupported environment — continue gracefully without blocking play
      sdkReady = true;
      return false;
    }
  })();
  return initPromise;
}

export function pokiGameLoadingFinished(): void {
  if (loadingFinishedSent) return;
  const sdk = getSdk();
  if (!sdk || !sdkReady) {
    void initPoki().then(() => {
      if (loadingFinishedSent) return;
      const readySdk = getSdk();
      if (readySdk) {
        loadingFinishedSent = true;
        try {
          readySdk.gameLoadingFinished();
        } catch {
          // Ignore SDK errors
        }
      }
    });
    return;
  }
  loadingFinishedSent = true;
  try {
    sdk.gameLoadingFinished();
  } catch {
    // Ignore SDK errors
  }
}

export function pokiSyncGameplay(phase: GamePhase, garageOpen: boolean): void {
  const target = shouldGameplayBeActive(phase, garageOpen, lifecycle.getState().adInProgress);
  const action = lifecycle.transitionGameplay(target);
  if (action === 'none') return;

  const sdk = getSdk();
  if (!sdk || !sdkReady) return;
  try {
    if (action === 'start') {
      sdk.gameplayStart();
    } else {
      sdk.gameplayStop();
    }
  } catch {
    // Ignore SDK errors
  }
}

export function isPokiAdActive(): boolean {
  return lifecycle.getState().adInProgress;
}

export async function pokiCommercialBreak(
  onBeforeAd?: () => void,
  onAfterAd?: () => void
): Promise<void> {
  const sdk = getSdk();
  if (!sdk || !sdkReady) return;
  if (!lifecycle.beginAd()) return;

  const stopAction = lifecycle.transitionGameplay(false);
  if (stopAction === 'stop') {
    try {
      sdk.gameplayStop();
    } catch {
      // Ignore SDK errors
    }
  }

  onBeforeAd?.();
  try {
    await sdk.commercialBreak();
  } catch {
    // Always continue gameplay even if ad fails or is blocked
  } finally {
    lifecycle.endAd();
    onAfterAd?.();
  }
}

export async function pokiRewardedBreak(
  onBeforeAd?: () => void,
  onAfterAd?: () => void
): Promise<boolean> {
  const sdk = getSdk();
  if (!sdk || !sdkReady) return false;
  if (!lifecycle.beginAd()) return false;

  const stopAction = lifecycle.transitionGameplay(false);
  if (stopAction === 'stop') {
    try {
      sdk.gameplayStop();
    } catch {
      // Ignore SDK errors
    }
  }

  onBeforeAd?.();
  let rewarded = false;
  try {
    rewarded = Boolean(await sdk.rewardedBreak());
  } catch {
    rewarded = false;
  } finally {
    lifecycle.endAd();
    onAfterAd?.();
  }
  return rewarded;
}

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as WebBrowser from 'expo-web-browser';
import { API_BASE_URL, DARK_THEME, LIGHT_THEME, type ThemeMode, type ThemePalette } from '../constants/theme';
import {
  authLogin,
  authLogout,
  authRedeemCode,
  authSignup,
  deleteGarmentInCloud,
  deleteLookInCloud,
  fetchMyCloset,
  fetchPublicCatalog,
  fetchServerAiStatus,
  syncFitOverridesToCloud,
  syncGarmentToCloud,
  syncLookToCloud,
  syncModelToCloud,
  updateGarmentInCloud,
} from '../services/api';
import { deleteLocalMediaFile, persistDataUrlToFile } from '../utils/mediaStorage';
import type {
  AuthUser,
  CreatorProfile,
  FitAdjust,
  Garment,
  GarmentCategory,
  Lookbook,
  SavedLook,
  UserModel,
} from '../types';

const STORAGE_ONBOARDED = 'atelier_mobile_onboarded_v1';
const STORAGE_MY_MODEL = 'atelier_mobile_model_v1';
const STORAGE_MY_GARMENTS = 'atelier_mobile_garments_v1';
const STORAGE_FIT_OVERRIDES = 'atelier_mobile_fit_overrides_v1';
const STORAGE_SAVED_LOOKS = 'atelier_mobile_saved_looks_v1';
const STORAGE_GEMINI_KEY = 'atelier_mobile_gemini_key_v1';
const STORAGE_HF_TOKEN = 'atelier_mobile_hf_token_v1';
const STORAGE_AI_PROVIDER = 'atelier_mobile_ai_provider_v1';
const STORAGE_AUTH_TOKEN = 'atelier_mobile_auth_token_v1';
const STORAGE_AUTH_USER = 'atelier_mobile_auth_user_v1';
const STORAGE_THEME_MODE = 'atelier_mobile_theme_mode_v1';
const STORAGE_COMBO_CACHE = 'atelier_mobile_combo_cache_v1';

interface CachedComboEntry {
  uri: string;
  createdAt: number;
}

export const DEFAULT_MOBILE_MODEL: UserModel = {
  id: 'editorial_f',
  label: 'Studio Model I',
  photoUrl: `${API_BASE_URL}/assets/models/editorial_f.webp`,
  heightCm: 174,
  bodyFit: 'Tailored',
  landmarks: {
    headTopY: 0.067,
    chinY: 0.175,
    shoulderY: 0.222,
    waistY: 0.425,
    hipY: 0.515,
    ankleY: 0.905,
    shoulderWidthRatio: 0.315,
    centerX: 0.5,
  },
};

export const SECOND_MOBILE_MODEL: UserModel = {
  id: 'editorial_m',
  label: 'Studio Model II',
  photoUrl: `${API_BASE_URL}/assets/models/editorial_m.webp`,
  heightCm: 183,
  bodyFit: 'Relaxed',
  landmarks: {
    headTopY: 0.063,
    chinY: 0.172,
    shoulderY: 0.228,
    waistY: 0.505,
    hipY: 0.57,
    ankleY: 0.908,
    shoulderWidthRatio: 0.375,
    centerX: 0.5,
  },
};

interface AtelierContextValue {
  ready: boolean;
  onboarded: boolean;
  completeOnboarding: () => Promise<void>;
  resetOnboarding: () => Promise<void>;
  catalogError: string | null;
  refreshCatalog: () => Promise<void>;
  serverAiReady: boolean;
  user: AuthUser | null;
  authToken: string | null;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, displayName?: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  continueAsGuest: () => Promise<void>;
  signOut: () => Promise<void>;
  model: UserModel;
  saveModel: (m: UserModel) => Promise<void>;
  studioModels: UserModel[];
  garments: Garment[];
  myGarments: Garment[];
  addGarment: (g: Garment) => Promise<void>;
  addGarments: (items: Garment[]) => Promise<void>;
  updateGarment: (id: string, patch: Partial<Garment>) => Promise<void>;
  removeGarment: (id: string) => Promise<void>;
  profiles: CreatorProfile[];
  looks: Lookbook[];
  savedLooks: SavedLook[];
  saveLook: (input: { title: string; garmentIds: string[]; aiRenderUrl?: string; modelPhotoUrl?: string }) => Promise<SavedLook>;
  deleteSavedLook: (id: string) => Promise<void>;
  equipped: Partial<Record<GarmentCategory, Garment>>;
  setSlot: (cat: GarmentCategory, g: Garment | null) => void;
  applyLookIds: (ids: string[]) => void;
  shuffleOutfit: (occasion?: string) => void;
  fitOverrides: Record<string, FitAdjust>;
  updateFit: (garmentId: string, next: FitAdjust) => void;
  aiProvider: 'huggingface' | 'gemini';
  setAiProvider: (p: 'huggingface' | 'gemini') => void;
  hfToken: string;
  setHfToken: (t: string) => void;
  geminiApiKey: string;
  setGeminiApiKey: (k: string) => void;
  themeMode: ThemeMode;
  isDark: boolean;
  theme: ThemePalette;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  comboCacheCount: number;
  getCachedComboRender: (comboKey: string) => string | null;
  saveComboRender: (comboKey: string, imageUrl: string) => Promise<string>;
}

const AtelierContext = createContext<AtelierContextValue | null>(null);

export function AtelierProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [onboarded, setOnboarded] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [serverAiReady, setServerAiReady] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);

  const [model, setModel] = useState<UserModel>(DEFAULT_MOBILE_MODEL);
  const [studioModels, setStudioModels] = useState<UserModel[]>([DEFAULT_MOBILE_MODEL, SECOND_MOBILE_MODEL]);
  const [catalogGarments, setCatalogGarments] = useState<Garment[]>([]);
  const [myGarments, setMyGarments] = useState<Garment[]>([]);
  const [profiles, setProfiles] = useState<CreatorProfile[]>([]);
  const [looks, setLooks] = useState<Lookbook[]>([]);
  const [savedLooks, setSavedLooks] = useState<SavedLook[]>([]);
  const [equipped, setEquipped] = useState<Partial<Record<GarmentCategory, Garment>>>({});
  const [fitOverrides, setFitOverrides] = useState<Record<string, FitAdjust>>({});

  const [aiProvider, setAiProviderState] = useState<'huggingface' | 'gemini'>('gemini');
  const [hfToken, setHfTokenState] = useState('');
  const [geminiApiKey, setGeminiApiKeyState] = useState('');
  const [themeMode, setThemeModeState] = useState<ThemeMode>('light');
  const [comboCache, setComboCache] = useState<Record<string, CachedComboEntry>>({});

  const isDark = themeMode === 'dark';
  const theme = isDark ? DARK_THEME : LIGHT_THEME;

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
    AsyncStorage.setItem(STORAGE_THEME_MODE, mode).catch(() => {});
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeModeState((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      AsyncStorage.setItem(STORAGE_THEME_MODE, next).catch(() => {});
      return next;
    });
  }, []);

  const getCachedComboRender = useCallback(
    (comboKey: string): string | null => {
      if (!comboKey) return null;
      return comboCache[comboKey]?.uri || null;
    },
    [comboCache]
  );

  const saveComboRender = useCallback(async (comboKey: string, imageUrl: string): Promise<string> => {
    if (!comboKey || !imageUrl) return imageUrl;
    const persistedUri = imageUrl.startsWith('data:')
      ? await persistDataUrlToFile(imageUrl, 'combo')
      : imageUrl;
    setComboCache((prev) => {
      const prevEntry = prev[comboKey];
      if (prevEntry && prevEntry.uri !== persistedUri) {
        deleteLocalMediaFile(prevEntry.uri);
      }
      const next: Record<string, CachedComboEntry> = {
        ...prev,
        [comboKey]: { uri: persistedUri, createdAt: Date.now() },
      };
      // Prune LRU beyond 60 cached realistic combos
      const entries = Object.entries(next);
      if (entries.length > 60) {
        entries.sort((a, b) => b[1].createdAt - a[1].createdAt);
        const kept = entries.slice(0, 60);
        for (const [, dropped] of entries.slice(60)) {
          deleteLocalMediaFile(dropped.uri);
        }
        const trimmed = Object.fromEntries(kept);
        AsyncStorage.setItem(STORAGE_COMBO_CACHE, JSON.stringify(trimmed)).catch(() => {});
        return trimmed;
      }
      AsyncStorage.setItem(STORAGE_COMBO_CACHE, JSON.stringify(next)).catch(() => {});
      return next;
    });
    return persistedUri;
  }, []);

  const authTokenRef = useRef<string | null>(null);
  authTokenRef.current = authToken;
  const myGarmentsRef = useRef<Garment[]>([]);
  myGarmentsRef.current = myGarments;
  const modelRef = useRef<UserModel>(model);
  modelRef.current = model;

  const setAiProvider = (p: 'huggingface' | 'gemini') => {
    setAiProviderState(p);
    AsyncStorage.setItem(STORAGE_AI_PROVIDER, p).catch(() => {});
  };

  const setHfToken = (t: string) => {
    setHfTokenState(t);
    AsyncStorage.setItem(STORAGE_HF_TOKEN, t).catch(() => {});
  };

  const setGeminiApiKey = (k: string) => {
    setGeminiApiKeyState(k);
    AsyncStorage.setItem(STORAGE_GEMINI_KEY, k).catch(() => {});
  };

  const hydrateFromCloudCloset = useCallback(async (token: string, uploadGuestItems = false) => {
    try {
      const cloud = await fetchMyCloset(token);
      setUser(cloud.user);
      AsyncStorage.setItem(STORAGE_AUTH_USER, JSON.stringify(cloud.user)).catch(() => {});

      // Convert any cloud base64 cutouts/models to local file:// cache for instant rendering
      const cachedGarments = await Promise.all(
        cloud.garments.map(async (g) => ({
          ...g,
          cutoutUrl: g.cutoutUrl?.startsWith('data:')
            ? await persistDataUrlToFile(g.cutoutUrl, g.category || 'garment')
            : g.cutoutUrl,
        }))
      );

      let mergedGarments = cachedGarments;
      if (uploadGuestItems) {
        const guestItems = myGarmentsRef.current.filter((g) => g.ownerId === 'local');
        if (guestItems.length > 0) {
          const uploaded: Garment[] = [];
          for (const g of guestItems) {
            try {
              const saved = await syncGarmentToCloud(token, g);
              uploaded.push({ ...saved, cutoutUrl: g.cutoutUrl });
            } catch {
              // keep local item if upload failed
              uploaded.push(g);
            }
          }
          mergedGarments = [...uploaded, ...cachedGarments];
        }
      }

      setMyGarments(mergedGarments);
      AsyncStorage.setItem(STORAGE_MY_GARMENTS, JSON.stringify(mergedGarments)).catch(() => {});

      if (cloud.model) {
        const cachedModelUrl = cloud.model.photoUrl?.startsWith('data:')
          ? await persistDataUrlToFile(cloud.model.photoUrl, 'model')
          : cloud.model.photoUrl;
        const cachedModel = { ...cloud.model, photoUrl: cachedModelUrl };
        setModel(cachedModel);
        AsyncStorage.setItem(STORAGE_MY_MODEL, JSON.stringify(cachedModel)).catch(() => {});
      } else if (uploadGuestItems && modelRef.current.id.startsWith('custom')) {
        syncModelToCloud(token, modelRef.current).catch(() => {});
      }

      const cachedLooks = await Promise.all(
        cloud.savedLooks.map(async (l) => ({
          ...l,
          aiRenderUrl: l.aiRenderUrl?.startsWith('data:')
            ? await persistDataUrlToFile(l.aiRenderUrl, 'look')
            : l.aiRenderUrl,
        }))
      );
      setSavedLooks(cachedLooks);
      AsyncStorage.setItem(STORAGE_SAVED_LOOKS, JSON.stringify(cachedLooks)).catch(() => {});

      if (cloud.fitOverrides && Object.keys(cloud.fitOverrides).length > 0) {
        setFitOverrides(cloud.fitOverrides);
        AsyncStorage.setItem(STORAGE_FIT_OVERRIDES, JSON.stringify(cloud.fitOverrides)).catch(() => {});
      }
    } catch {
      // keep local cache if offline
    }
  }, []);

  const loadCatalog = useCallback(async (seedDefaultOutfit = false) => {
    try {
      setCatalogError(null);
      const [boot, aiStatus] = await Promise.all([fetchPublicCatalog(), fetchServerAiStatus()]);
      setServerAiReady(aiStatus.serverGeminiConfigured);
      setCatalogGarments(boot.garments);
      setProfiles(boot.profiles);
      setLooks(boot.looks);
      if (boot.studioModels.length) setStudioModels(boot.studioModels);

      if (seedDefaultOutfit) {
        const byId = (id: string) => boot.garments.find((g) => g.id === id);
        setEquipped((prev) => {
          if (Object.keys(prev).length > 0) return prev;
          return {
            ...(byId('g_trench_camel') ? { outerwear: byId('g_trench_camel') } : {}),
            ...(byId('g_trousers_oatmeal') ? { bottom: byId('g_trousers_oatmeal') } : {}),
            ...(byId('g_loafers_black') ? { footwear: byId('g_loafers_black') } : {}),
          };
        });
      }
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Unable to reach ATELIER catalog.');
    }
  }, []);

  useEffect(() => {
    (async () => {
      let restoredToken: string | null = null;
      try {
        const [
          flag,
          savedModelRaw,
          savedGarmentsRaw,
          savedFitsRaw,
          savedLooksRaw,
          savedGemini,
          savedHf,
          savedProvider,
          savedToken,
          savedUserRaw,
          savedTheme,
          savedComboCacheRaw,
        ] = await Promise.all([
          AsyncStorage.getItem(STORAGE_ONBOARDED),
          AsyncStorage.getItem(STORAGE_MY_MODEL),
          AsyncStorage.getItem(STORAGE_MY_GARMENTS),
          AsyncStorage.getItem(STORAGE_FIT_OVERRIDES),
          AsyncStorage.getItem(STORAGE_SAVED_LOOKS),
          AsyncStorage.getItem(STORAGE_GEMINI_KEY),
          AsyncStorage.getItem(STORAGE_HF_TOKEN),
          AsyncStorage.getItem(STORAGE_AI_PROVIDER),
          AsyncStorage.getItem(STORAGE_AUTH_TOKEN),
          AsyncStorage.getItem(STORAGE_AUTH_USER),
          AsyncStorage.getItem(STORAGE_THEME_MODE),
          AsyncStorage.getItem(STORAGE_COMBO_CACHE),
        ]);
        if (flag === '1') setOnboarded(true);
        if (savedTheme === 'light' || savedTheme === 'dark') setThemeModeState(savedTheme);
        if (savedComboCacheRaw) setComboCache(JSON.parse(savedComboCacheRaw));
        if (savedFitsRaw) setFitOverrides(JSON.parse(savedFitsRaw));
        if (savedLooksRaw) setSavedLooks(JSON.parse(savedLooksRaw));
        if (savedGemini) setGeminiApiKeyState(savedGemini);
        if (savedHf) setHfTokenState(savedHf);
        if (savedProvider === 'huggingface' || savedProvider === 'gemini') {
          setAiProviderState(savedProvider);
        }
        if (savedToken) {
          restoredToken = savedToken;
          setAuthToken(savedToken);
        }
        if (savedUserRaw) {
          setUser(JSON.parse(savedUserRaw));
        }

        if (savedModelRaw) {
          const parsedModel: UserModel = JSON.parse(savedModelRaw);
          if (parsedModel.photoUrl?.startsWith('data:')) {
            const fileUri = await persistDataUrlToFile(parsedModel.photoUrl, 'model');
            const migrated = { ...parsedModel, photoUrl: fileUri };
            setModel(migrated);
            AsyncStorage.setItem(STORAGE_MY_MODEL, JSON.stringify(migrated)).catch(() => {});
          } else {
            setModel(parsedModel);
          }
        }

        if (savedGarmentsRaw) {
          const parsedGarments: Garment[] = JSON.parse(savedGarmentsRaw);
          let didMigrate = false;
          const migratedList = await Promise.all(
            parsedGarments.map(async (g) => {
              if (g.cutoutUrl?.startsWith('data:')) {
                const fileUri = await persistDataUrlToFile(g.cutoutUrl, g.category || 'garment');
                if (fileUri !== g.cutoutUrl) didMigrate = true;
                return { ...g, cutoutUrl: fileUri };
              }
              return g;
            })
          );
          setMyGarments(migratedList);
          if (didMigrate) {
            AsyncStorage.setItem(STORAGE_MY_GARMENTS, JSON.stringify(migratedList)).catch(() => {});
          }
        }
      } catch {
        // ignore storage errors
      }

      await Promise.all([
        loadCatalog(true),
        restoredToken ? hydrateFromCloudCloset(restoredToken, false) : Promise.resolve(),
      ]);
      setReady(true);
    })();
  }, [loadCatalog, hydrateFromCloudCloset]);

  const applyNewSession = async (session: { token: string; user: AuthUser }) => {
    setAuthToken(session.token);
    setUser(session.user);
    await Promise.all([
      AsyncStorage.setItem(STORAGE_AUTH_TOKEN, session.token),
      AsyncStorage.setItem(STORAGE_AUTH_USER, JSON.stringify(session.user)),
    ]).catch(() => {});
    await hydrateFromCloudCloset(session.token, true);
  };

  const signInWithEmail = async (email: string, password: string) => {
    const session = await authLogin({ email, password });
    await applyNewSession(session);
  };

  const signUpWithEmail = async (email: string, password: string, displayName?: string) => {
    const session = await authSignup({ email, password, displayName });
    await applyNewSession(session);
  };

  const signInWithGoogle = async () => {
    // Pre-flight check so we never open the web app SPA if Cloud Run hasn't deployed /mobile-auth yet
    const probe = await fetch(`${API_BASE_URL}/mobile-auth`, { method: 'GET' });
    const hasBridgeHeader = probe.headers.get('x-atelier-mobile-auth') === '1';
    const html = await probe.text();
    if (!hasBridgeHeader && !html.includes('ATELIER — Sign in with Google')) {
      throw new Error(
        'Backend sign-in bridge is not live yet — redeploy Cloud Run with the latest code to enable Google Sign-In.'
      );
    }

    const redirectUri = 'atelier://auth';
    const result = await WebBrowser.openAuthSessionAsync(`${API_BASE_URL}/mobile-auth`, redirectUri);
    if (result.type !== 'success' || !result.url) {
      throw new Error('Google sign-in was cancelled.');
    }
    const parsed = new URL(result.url);
    const code = parsed.searchParams.get('code');
    if (!code) {
      throw new Error('Missing sign-in code from Google.');
    }
    const session = await authRedeemCode(code);
    await applyNewSession(session);
  };

  const continueAsGuest = async () => {
    const guestUser: AuthUser = {
      uid: 'guest_local',
      email: '',
      displayName: 'ATELIER Studio',
      photoURL: '',
      handle: 'studio',
    };
    setAuthToken(null);
    setUser(guestUser);
    setOnboarded(true);
    await Promise.all([
      AsyncStorage.removeItem(STORAGE_AUTH_TOKEN),
      AsyncStorage.setItem(STORAGE_AUTH_USER, JSON.stringify(guestUser)),
      AsyncStorage.setItem(STORAGE_ONBOARDED, '1'),
    ]).catch(() => {});
  };

  const signOut = async () => {
    const tok = authTokenRef.current;
    if (tok) authLogout(tok).catch(() => {});
    setAuthToken(null);
    setUser(null);
    setMyGarments([]);
    setSavedLooks([]);
    setFitOverrides({});
    setModel(DEFAULT_MOBILE_MODEL);
    await Promise.all([
      AsyncStorage.removeItem(STORAGE_AUTH_TOKEN),
      AsyncStorage.removeItem(STORAGE_AUTH_USER),
      AsyncStorage.removeItem(STORAGE_MY_GARMENTS),
      AsyncStorage.removeItem(STORAGE_MY_MODEL),
      AsyncStorage.removeItem(STORAGE_SAVED_LOOKS),
      AsyncStorage.removeItem(STORAGE_FIT_OVERRIDES),
    ]).catch(() => {});
  };

  const garments = useMemo(() => {
    const seen = new Set<string>();
    return [...myGarments, ...catalogGarments].filter((g) => {
      if (seen.has(g.id)) return false;
      seen.add(g.id);
      return true;
    });
  }, [myGarments, catalogGarments]);

  const completeOnboarding = async () => {
    setOnboarded(true);
    await AsyncStorage.setItem(STORAGE_ONBOARDED, '1').catch(() => {});
  };

  const resetOnboarding = async () => {
    setOnboarded(false);
    await AsyncStorage.removeItem(STORAGE_ONBOARDED).catch(() => {});
  };

  const saveModel = async (m: UserModel) => {
    const photoUrl = m.photoUrl?.startsWith('data:')
      ? await persistDataUrlToFile(m.photoUrl, 'model')
      : m.photoUrl;
    const stored: UserModel = { ...m, photoUrl };
    setModel((prev) => {
      if (prev.photoUrl && prev.photoUrl !== stored.photoUrl) {
        deleteLocalMediaFile(prev.photoUrl);
      }
      return stored;
    });
    await AsyncStorage.setItem(STORAGE_MY_MODEL, JSON.stringify(stored)).catch(() => {});
    if (authTokenRef.current) {
      syncModelToCloud(authTokenRef.current, stored).catch(() => {});
    }
  };

  const addGarment = async (g: Garment) => {
    const cutoutUrl = g.cutoutUrl?.startsWith('data:')
      ? await persistDataUrlToFile(g.cutoutUrl, g.category || 'garment')
      : g.cutoutUrl;
    let stored: Garment = { ...g, cutoutUrl };
    if (authTokenRef.current) {
      try {
        const cloudSaved = await syncGarmentToCloud(authTokenRef.current, stored);
        stored = { ...cloudSaved, cutoutUrl };
      } catch {
        // keep locally even if offline
      }
    }
    setMyGarments((prev) => {
      const next = [stored, ...prev];
      AsyncStorage.setItem(STORAGE_MY_GARMENTS, JSON.stringify(next)).catch(() => {});
      return next;
    });
    setEquipped((prev) => ({ ...prev, [stored.category]: stored }));
  };

  const addGarments = async (items: Garment[]) => {
    if (!items.length) return;
    const storedItems = await Promise.all(
      items.map(async (g) => {
        const cutoutUrl = g.cutoutUrl?.startsWith('data:')
          ? await persistDataUrlToFile(g.cutoutUrl, g.category || 'garment')
          : g.cutoutUrl;
        let stored: Garment = { ...g, cutoutUrl };
        if (authTokenRef.current) {
          try {
            const cloudSaved = await syncGarmentToCloud(authTokenRef.current, stored);
            stored = { ...cloudSaved, cutoutUrl };
          } catch {
            // keep locally
          }
        }
        return stored;
      })
    );
    setMyGarments((prev) => {
      const next = [...storedItems, ...prev];
      AsyncStorage.setItem(STORAGE_MY_GARMENTS, JSON.stringify(next)).catch(() => {});
      return next;
    });
    setEquipped((prev) => {
      const next = { ...prev };
      for (const g of storedItems) {
        next[g.category] = g;
      }
      return next;
    });
  };

  const updateGarment = async (id: string, patch: Partial<Garment>) => {
    let updatedItem: Garment | null = null;
    setMyGarments((prev) => {
      const next = prev.map((g) => {
        if (g.id !== id) return g;
        updatedItem = { ...g, ...patch };
        return updatedItem;
      });
      AsyncStorage.setItem(STORAGE_MY_GARMENTS, JSON.stringify(next)).catch(() => {});
      return next;
    });
    if (updatedItem) {
      const item = updatedItem as Garment;
      setEquipped((prev) => {
        const next = { ...prev };
        for (const key of Object.keys(next) as GarmentCategory[]) {
          if (next[key]?.id === id) {
            delete next[key];
            next[item.category] = item;
          }
        }
        return next;
      });
    }
    if (authTokenRef.current) {
      updateGarmentInCloud(authTokenRef.current, id, patch).catch(() => {});
    }
  };

  const removeGarment = async (id: string) => {
    setMyGarments((prev) => {
      const target = prev.find((g) => g.id === id);
      if (target) deleteLocalMediaFile(target.cutoutUrl);
      const next = prev.filter((g) => g.id !== id);
      AsyncStorage.setItem(STORAGE_MY_GARMENTS, JSON.stringify(next)).catch(() => {});
      return next;
    });
    setEquipped((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(next) as GarmentCategory[]) {
        if (next[key]?.id === id) delete next[key];
      }
      return next;
    });
    if (authTokenRef.current) {
      deleteGarmentInCloud(authTokenRef.current, id).catch(() => {});
    }
  };

  const saveLook = async (input: {
    title: string;
    garmentIds: string[];
    aiRenderUrl?: string;
    modelPhotoUrl?: string;
  }): Promise<SavedLook> => {
    const persistedRender = input.aiRenderUrl?.startsWith('data:')
      ? await persistDataUrlToFile(input.aiRenderUrl, 'look')
      : input.aiRenderUrl;
    let look: SavedLook = {
      id: `look_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: input.title,
      createdAt: Date.now(),
      garmentIds: input.garmentIds,
      aiRenderUrl: persistedRender,
      modelPhotoUrl: input.modelPhotoUrl,
    };
    if (authTokenRef.current) {
      try {
        const cloudLook = await syncLookToCloud(authTokenRef.current, {
          ...input,
          aiRenderUrl: persistedRender,
        });
        look = { ...cloudLook, aiRenderUrl: persistedRender || cloudLook.aiRenderUrl };
      } catch {
        // keep locally
      }
    }
    setSavedLooks((prev) => {
      const next = [look, ...prev].slice(0, 40);
      AsyncStorage.setItem(STORAGE_SAVED_LOOKS, JSON.stringify(next)).catch(() => {});
      return next;
    });
    return look;
  };

  const deleteSavedLook = async (id: string) => {
    setSavedLooks((prev) => {
      const target = prev.find((l) => l.id === id);
      if (target?.aiRenderUrl) deleteLocalMediaFile(target.aiRenderUrl);
      const next = prev.filter((l) => l.id !== id);
      AsyncStorage.setItem(STORAGE_SAVED_LOOKS, JSON.stringify(next)).catch(() => {});
      return next;
    });
    if (authTokenRef.current) {
      deleteLookInCloud(authTokenRef.current, id).catch(() => {});
    }
  };

  const setSlot = (cat: GarmentCategory, g: Garment | null) => {
    setEquipped((prev) => {
      const next = { ...prev };
      if (!g) delete next[cat];
      else next[cat] = g;
      return next;
    });
  };

  const applyLookIds = (ids: string[]) => {
    const next: Partial<Record<GarmentCategory, Garment>> = {};
    ids.forEach((id) => {
      const g = garments.find((item) => item.id === id);
      if (g) next[g.category] = g;
    });
    setEquipped(next);
  };

  const shuffleOutfit = (occasion = 'All') => {
    const uppers = garments.filter((g) => g.category === 'outerwear' || g.category === 'top');
    const bottoms = garments.filter((g) => g.category === 'bottom');
    const shoes = garments.filter((g) => g.category === 'footwear');
    const pick = (arr: Garment[]) => (arr.length ? arr[Math.floor(Math.random() * arr.length)] : null);
    const filterOcc = (arr: Garment[]) => {
      if (occasion === 'Work') {
        const m = arr.filter((g) => /blazer|trench|trouser|loafer|shirt|knit/i.test(g.title));
        return m.length ? m : arr;
      }
      if (occasion === 'Weekend') {
        const m = arr.filter((g) => /bomber|chore|denim|tee|sneaker/i.test(g.title));
        return m.length ? m : arr;
      }
      return arr;
    };
    const u = pick(filterOcc(uppers));
    const b = pick(filterOcc(bottoms));
    const s = pick(filterOcc(shoes));
    setTimeout(() => {
      setSlot('dress', null);
      if (u?.category === 'outerwear') setSlot('outerwear', u);
      else {
        setSlot('outerwear', null);
        setSlot('top', u);
      }
    }, 0);
    setTimeout(() => setSlot('bottom', b), 110);
    setTimeout(() => setSlot('footwear', s), 220);
  };

  const updateFit = (garmentId: string, next: FitAdjust) => {
    setFitOverrides((prev) => {
      const updated = { ...prev, [garmentId]: next };
      AsyncStorage.setItem(STORAGE_FIT_OVERRIDES, JSON.stringify(updated)).catch(() => {});
      if (authTokenRef.current) {
        syncFitOverridesToCloud(authTokenRef.current, updated).catch(() => {});
      }
      return updated;
    });
  };

  return (
    <AtelierContext.Provider
      value={{
        ready,
        onboarded,
        completeOnboarding,
        resetOnboarding,
        catalogError,
        refreshCatalog: () => loadCatalog(false),
        serverAiReady,
        user,
        authToken,
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        continueAsGuest,
        signOut,
        model,
        saveModel,
        studioModels,
        garments,
        myGarments,
        addGarment,
        addGarments,
        updateGarment,
        removeGarment,
        profiles,
        looks,
        savedLooks,
        saveLook,
        deleteSavedLook,
        equipped,
        setSlot,
        applyLookIds,
        shuffleOutfit,
        fitOverrides,
        updateFit,
        aiProvider,
        setAiProvider,
        hfToken,
        setHfToken,
        geminiApiKey,
        setGeminiApiKey,
        themeMode,
        isDark,
        theme,
        setThemeMode,
        toggleTheme,
        comboCacheCount: Object.keys(comboCache).length,
        getCachedComboRender,
        saveComboRender,
      }}
    >
      {children}
    </AtelierContext.Provider>
  );
}

export function useAtelier() {
  const ctx = useContext(AtelierContext);
  if (!ctx) throw new Error('useAtelier must be used inside AtelierProvider');
  return ctx;
}

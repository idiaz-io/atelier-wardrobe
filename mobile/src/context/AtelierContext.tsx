import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../constants/theme';
import { fetchPublicCatalog } from '../services/api';
import { deleteLocalMediaFile, persistDataUrlToFile } from '../utils/mediaStorage';
import type {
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
}

const AtelierContext = createContext<AtelierContextValue | null>(null);

export function AtelierProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [onboarded, setOnboarded] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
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

  const loadCatalog = useCallback(async (seedDefaultOutfit = false) => {
    try {
      setCatalogError(null);
      const boot = await fetchPublicCatalog();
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
        ] = await Promise.all([
          AsyncStorage.getItem(STORAGE_ONBOARDED),
          AsyncStorage.getItem(STORAGE_MY_MODEL),
          AsyncStorage.getItem(STORAGE_MY_GARMENTS),
          AsyncStorage.getItem(STORAGE_FIT_OVERRIDES),
          AsyncStorage.getItem(STORAGE_SAVED_LOOKS),
          AsyncStorage.getItem(STORAGE_GEMINI_KEY),
          AsyncStorage.getItem(STORAGE_HF_TOKEN),
          AsyncStorage.getItem(STORAGE_AI_PROVIDER),
        ]);
        if (flag === '1') setOnboarded(true);
        if (savedFitsRaw) setFitOverrides(JSON.parse(savedFitsRaw));
        if (savedLooksRaw) setSavedLooks(JSON.parse(savedLooksRaw));
        if (savedGemini) setGeminiApiKeyState(savedGemini);
        if (savedHf) setHfTokenState(savedHf);
        if (savedProvider === 'huggingface' || savedProvider === 'gemini') {
          setAiProviderState(savedProvider);
        }

        // Load & transparently migrate legacy base64 model photo to local file:// storage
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

        // Load & transparently migrate legacy base64 garment cutouts to local file:// storage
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

      await loadCatalog(true);
      setReady(true);
    })();
  }, [loadCatalog]);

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
  };

  const addGarment = async (g: Garment) => {
    const cutoutUrl = g.cutoutUrl?.startsWith('data:')
      ? await persistDataUrlToFile(g.cutoutUrl, g.category || 'garment')
      : g.cutoutUrl;
    const stored: Garment = { ...g, cutoutUrl };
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
      items.map(async (g) => ({
        ...g,
        cutoutUrl: g.cutoutUrl?.startsWith('data:')
          ? await persistDataUrlToFile(g.cutoutUrl, g.category || 'garment')
          : g.cutoutUrl,
      }))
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
    const look: SavedLook = {
      id: `look_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: input.title,
      createdAt: Date.now(),
      garmentIds: input.garmentIds,
      aiRenderUrl: persistedRender,
      modelPhotoUrl: input.modelPhotoUrl,
    };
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

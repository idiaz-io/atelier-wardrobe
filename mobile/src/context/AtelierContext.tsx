import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../constants/theme';
import { fetchPublicCatalog } from '../services/api';
import type {
  CreatorProfile,
  FitAdjust,
  Garment,
  GarmentCategory,
  Lookbook,
  UserModel,
} from '../types';

const STORAGE_ONBOARDED = 'atelier_mobile_onboarded_v1';
const STORAGE_MY_MODEL = 'atelier_mobile_model_v1';
const STORAGE_MY_GARMENTS = 'atelier_mobile_garments_v1';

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
  model: UserModel;
  saveModel: (m: UserModel) => Promise<void>;
  studioModels: UserModel[];
  garments: Garment[];
  myGarments: Garment[];
  addGarment: (g: Garment) => Promise<void>;
  removeGarment: (id: string) => Promise<void>;
  profiles: CreatorProfile[];
  looks: Lookbook[];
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
  const [model, setModel] = useState<UserModel>(DEFAULT_MOBILE_MODEL);
  const [studioModels, setStudioModels] = useState<UserModel[]>([DEFAULT_MOBILE_MODEL, SECOND_MOBILE_MODEL]);
  const [catalogGarments, setCatalogGarments] = useState<Garment[]>([]);
  const [myGarments, setMyGarments] = useState<Garment[]>([]);
  const [profiles, setProfiles] = useState<CreatorProfile[]>([]);
  const [looks, setLooks] = useState<Lookbook[]>([]);
  const [equipped, setEquipped] = useState<Partial<Record<GarmentCategory, Garment>>>({});
  const [fitOverrides, setFitOverrides] = useState<Record<string, FitAdjust>>({});

  const [aiProvider, setAiProvider] = useState<'huggingface' | 'gemini'>('huggingface');
  const [hfToken, setHfToken] = useState('');
  const [geminiApiKey, setGeminiApiKey] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [flag, savedModel, savedGarments] = await Promise.all([
          AsyncStorage.getItem(STORAGE_ONBOARDED),
          AsyncStorage.getItem(STORAGE_MY_MODEL),
          AsyncStorage.getItem(STORAGE_MY_GARMENTS),
        ]);
        if (flag === '1') setOnboarded(true);
        if (savedModel) setModel(JSON.parse(savedModel));
        if (savedGarments) setMyGarments(JSON.parse(savedGarments));
      } catch {
        // ignore storage errors
      }

      try {
        const boot = await fetchPublicCatalog();
        setCatalogGarments(boot.garments);
        setProfiles(boot.profiles);
        setLooks(boot.looks);
        if (boot.studioModels.length) setStudioModels(boot.studioModels);

        const byId = (id: string) => boot.garments.find((g) => g.id === id);
        setEquipped({
          ...(byId('g_trench_camel') ? { outerwear: byId('g_trench_camel') } : {}),
          ...(byId('g_trousers_oatmeal') ? { bottom: byId('g_trousers_oatmeal') } : {}),
          ...(byId('g_loafers_black') ? { footwear: byId('g_loafers_black') } : {}),
        });
      } catch {
        // graceful offline notice
      } finally {
        setReady(true);
      }
    })();
  }, []);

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
    setModel(m);
    await AsyncStorage.setItem(STORAGE_MY_MODEL, JSON.stringify(m)).catch(() => {});
  };

  const addGarment = async (g: Garment) => {
    const next = [g, ...myGarments];
    setMyGarments(next);
    setEquipped((prev) => ({ ...prev, [g.category]: g }));
    await AsyncStorage.setItem(STORAGE_MY_GARMENTS, JSON.stringify(next)).catch(() => {});
  };

  const removeGarment = async (id: string) => {
    const next = myGarments.filter((g) => g.id !== id);
    setMyGarments(next);
    await AsyncStorage.setItem(STORAGE_MY_GARMENTS, JSON.stringify(next)).catch(() => {});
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
    setFitOverrides((prev) => ({ ...prev, [garmentId]: next }));
  };

  return (
    <AtelierContext.Provider
      value={{
        ready,
        onboarded,
        completeOnboarding,
        resetOnboarding,
        model,
        saveModel,
        studioModels,
        garments,
        myGarments,
        addGarment,
        removeGarment,
        profiles,
        looks,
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

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';
import type { AppState, CheckInInput, ObjectiveInput, ProjectInput } from './types';

const EMPTY: AppState = { projects: [], objectives: [], checkins: [] };

interface StoreValue {
  state: AppState;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  createProject: (input: ProjectInput) => Promise<void>;
  updateProject: (id: string, input: Partial<ProjectInput>) => Promise<void>;
  duplicateProject: (id: string, year: number) => Promise<AppState>;
  deleteProject: (id: string) => Promise<void>;
  createObjective: (projectId: string, input: ObjectiveInput) => Promise<void>;
  updateObjective: (id: string, input: Partial<ObjectiveInput>) => Promise<void>;
  deleteObjective: (id: string) => Promise<void>;
  addCheckin: (objectiveId: string, input: CheckInInput) => Promise<AppState>;
  updateCheckin: (objectiveId: string, checkinId: string, input: Partial<CheckInInput>) => Promise<void>;
  deleteCheckin: (objectiveId: string, checkinId: string) => Promise<void>;
  importData: (backup: unknown) => Promise<void>;
}

const StoreCtx = createContext<StoreValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const next = await api.state();
      setState(next);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de chargement.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const value = useMemo<StoreValue>(() => {
    const run = async (fn: () => Promise<AppState>) => {
      const next = await fn();
      setState(next);
      setError(null);
      return next;
    };
    const mutate = (fn: () => Promise<AppState>) => run(fn).then(() => undefined);
    return {
      state,
      loading,
      error,
      reload,
      createProject: (input) => mutate(() => api.createProject(input)),
      updateProject: (id, input) => mutate(() => api.updateProject(id, input)),
      duplicateProject: (id, year) => run(() => api.duplicateProject(id, year)),
      deleteProject: (id) => mutate(() => api.deleteProject(id)),
      createObjective: (projectId, input) => mutate(() => api.createObjective(projectId, input)),
      updateObjective: (id, input) => mutate(() => api.updateObjective(id, input)),
      deleteObjective: (id) => mutate(() => api.deleteObjective(id)),
      addCheckin: (objectiveId, input) => run(() => api.addCheckin(objectiveId, input)),
      updateCheckin: (objectiveId, checkinId, input) =>
        mutate(() => api.updateCheckin(objectiveId, checkinId, input)),
      deleteCheckin: (objectiveId, checkinId) => mutate(() => api.deleteCheckin(objectiveId, checkinId)),
      importData: (backup) => mutate(() => api.importData(backup)),
    };
  }, [state, loading, error, reload]);

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useApp() {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error('useApp doit être utilisé dans AppProvider.');
  return ctx;
}

interface YearValue {
  year: number;
  setYear: (year: number) => void;
}

const YearCtx = createContext<YearValue | null>(null);

export function YearProvider({ children }: { children: ReactNode }) {
  const [year, setYear] = useState(() => new Date().getFullYear());
  const value = useMemo(() => ({ year, setYear }), [year]);
  return <YearCtx.Provider value={value}>{children}</YearCtx.Provider>;
}

export function useYear() {
  const ctx = useContext(YearCtx);
  if (!ctx) throw new Error('useYear doit être utilisé dans YearProvider.');
  return ctx;
}

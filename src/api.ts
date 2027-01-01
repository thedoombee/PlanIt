import type { AppState, CheckInInput, ObjectiveInput, ProjectInput } from './types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...init,
    });
  } catch {
    throw new Error('Le serveur ne répond pas. Vérifie que « npm run dev » tourne.');
  }
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    /* ignore */
  }
  if (!response.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: unknown }).error)
        : 'Une erreur est survenue.';
    throw new Error(message);
  }
  return data as T;
}

const send = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body ?? {}),
});

export const api = {
  state: () => request<AppState>('/state'),
  createProject: (input: ProjectInput) => request<AppState>('/projects', send('POST', input)),
  updateProject: (id: string, input: Partial<ProjectInput>) =>
    request<AppState>(`/projects/${id}`, send('PATCH', input)),
  duplicateProject: (id: string, year: number) =>
    request<AppState>(`/projects/${id}/duplicate`, send('POST', { year })),
  deleteProject: (id: string) => request<AppState>(`/projects/${id}`, { method: 'DELETE' }),
  createObjective: (projectId: string, input: ObjectiveInput) =>
    request<AppState>(`/projects/${projectId}/objectives`, send('POST', input)),
  updateObjective: (id: string, input: Partial<ObjectiveInput>) =>
    request<AppState>(`/objectives/${id}`, send('PATCH', input)),
  deleteObjective: (id: string) => request<AppState>(`/objectives/${id}`, { method: 'DELETE' }),
  addCheckin: (objectiveId: string, input: CheckInInput) =>
    request<AppState>(`/objectives/${objectiveId}/checkins`, send('POST', input)),
  updateCheckin: (objectiveId: string, checkinId: string, input: Partial<CheckInInput>) =>
    request<AppState>(`/objectives/${objectiveId}/checkins/${checkinId}`, send('PATCH', input)),
  deleteCheckin: (objectiveId: string, checkinId: string) =>
    request<AppState>(`/objectives/${objectiveId}/checkins/${checkinId}`, { method: 'DELETE' }),
  importData: (backup: unknown) => request<AppState>('/import', send('POST', backup)),
};

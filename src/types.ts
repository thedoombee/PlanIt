export type Metric = 'number' | 'percent' | 'check';
export type ProjectStatus = 'active' | 'paused' | 'done';
export type ArtKind = 'coil' | 'disc' | 'cubes' | 'stairs' | 'stack' | 'grid';

export interface Project {
  id: string;
  title: string;
  description: string;
  category: string;
  status: ProjectStatus;
  year: number;
  art: ArtKind;
  createdAt: string;
}

export interface Objective {
  id: string;
  projectId: string;
  title: string;
  description: string;
  metric: Metric;
  unit: string;
  start: number;
  target: number;
  current: number;
  deadline: string;
  createdAt: string;
  completedAt: string | null;
}

export interface CheckIn {
  id: string;
  objectiveId: string;
  projectId: string;
  date: string;
  value: number;
  delta: number;
  note: string;
  createdAt: string;
}

export interface AppState {
  projects: Project[];
  objectives: Objective[];
  checkins: CheckIn[];
}

export interface ProjectInput {
  title: string;
  description: string;
  category: string;
  status: ProjectStatus;
  year: number;
}

export interface ObjectiveInput {
  title: string;
  description: string;
  metric: Metric;
  unit: string;
  start: number;
  target: number;
  deadline: string;
}

export interface CheckInInput {
  value: number;
  note: string;
  date: string;
}

export type ObjStatus = 'done' | 'late' | 'soon' | 'active';

export const CATEGORIES = ['Santé', 'Culture', 'Travail', 'Apprentissage', 'Finances', 'Maison', 'Autre'];

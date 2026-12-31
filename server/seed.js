const DAY = 86400000;

const now = new Date();
now.setHours(12, 0, 0, 0);

function isoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shift(days) {
  const d = new Date(now);
  d.setDate(d.getDate() + days);
  return isoDate(d);
}

export const YEAR = now.getFullYear();

function project(id, title, description, category, art, daysAgo) {
  return {
    id,
    title,
    description,
    category,
    status: 'active',
    year: YEAR,
    art,
    createdAt: shift(-daysAgo),
  };
}

const projects = [
  project(
    'p_course',
    'Courir 10 km',
    "Passer de 3 à 10 km sans m'arrêter, trois sorties par semaine, et finir l'année avec de bonnes jambes.",
    'Santé',
    'coil',
    310,
  ),
  project(
    'p_livres',
    'Lire 24 livres',
    "Un livre tous les quinze jours, un carnet pour garder ce qui compte, et moins de temps passé à faire défiler l'écran.",
    'Culture',
    'disc',
    305,
  ),
  project(
    'p_studio',
    'Lancer mon studio',
    "Trouver mes cinq premiers clients en design d'interface sans sacrifier le soin apporté au travail.",
    'Travail',
    'cubes',
    270,
  ),
  project(
    'p_suede',
    'Apprendre le suédois',
    "Comprendre une conversation simple et tenir dix minutes au téléphone avec ma famille à Stockholm.",
    'Apprentissage',
    'stairs',
    280,
  ),
];

const rawObjectives = [
  // Courir 10 km
  {
    id: 'o_run10',
    projectId: 'p_course',
    title: "Courir 10 km sans m'arrêter",
    description: "Allure libre, sans marcher, une fois par semaine.",
    metric: 'number',
    unit: 'km',
    start: 0,
    target: 10,
    deadline: shift(45),
    series: [
      [-285, 3, 'Première sortie complète.'],
      [-215, 5, 'Boucle du parc sans pause.'],
      [-150, 6.5, ''],
      [-92, 7, ''],
      [-31, 8.5, '8,5 km, jambes lourdes mais régulières.'],
    ],
  },
  {
    id: 'o_runweeks',
    projectId: 'p_course',
    title: 'Sorties hebdomadaires',
    description: "Trois créneaux par semaine, mardi, jeudi et dimanche.",
    metric: 'number',
    unit: 'sorties',
    start: 0,
    target: 80,
    deadline: shift(20),
    series: [
      [-285, 12, ''],
      [-215, 26, ''],
      [-150, 40, ''],
      [-92, 55, ''],
      [-21, 64, ''],
    ],
  },
  {
    id: 'o_stretch',
    projectId: 'p_course',
    title: 'Étirements après chaque sortie',
    description: 'Cinq minutes, tous les jours de course.',
    metric: 'check',
    unit: '',
    start: 0,
    target: 1,
    deadline: shift(-25),
    series: [[-60, 1, "Habitude installée, plus de courbatures le lendemain."]],
  },
  // Lire 24 livres
  {
    id: 'o_books',
    projectId: 'p_livres',
    title: 'Livres terminés',
    description: "Romans, essais et deux bandes dessinées.",
    metric: 'number',
    unit: 'livres',
    start: 0,
    target: 24,
    deadline: shift(25),
    series: [
      [-280, 3, ''],
      [-228, 7, ''],
      [-170, 10, ''],
      [-112, 13, ''],
      [-60, 15, ''],
      [-12, 17, ''],
    ],
  },
  {
    id: 'o_pages',
    projectId: 'p_livres',
    title: 'Pages lues',
    description: '',
    metric: 'number',
    unit: 'pages',
    start: 0,
    target: 7200,
    deadline: shift(25),
    series: [
      [-280, 900, ''],
      [-228, 2150, ''],
      [-170, 3100, ''],
      [-112, 4020, ''],
      [-60, 4630, ''],
      [-12, 5140, ''],
    ],
  },
  {
    id: 'o_notes',
    projectId: 'p_livres',
    title: 'Carnet de lecture tenu à jour',
    description: 'Une fiche par livre : ce que je retiens, ce que je garde.',
    metric: 'check',
    unit: '',
    start: 0,
    target: 1,
    deadline: shift(25),
    series: [[-40, 1, 'Dernière fiche : un essai sur la marche.']],
  },
  // Lancer mon studio
  {
    id: 'o_prospects',
    projectId: 'p_studio',
    title: 'Prospects contactés',
    description: 'Un message personnalisé par entreprise, jamais de copier-coller.',
    metric: 'number',
    unit: 'prospects',
    start: 0,
    target: 60,
    deadline: shift(30),
    series: [
      [-255, 6, ''],
      [-192, 14, ''],
      [-132, 22, ''],
      [-72, 31, ''],
      [-9, 38, ''],
    ],
  },
  {
    id: 'o_proposals',
    projectId: 'p_studio',
    title: 'Propositions envoyées',
    description: '',
    metric: 'number',
    unit: 'propositions',
    start: 0,
    target: 15,
    deadline: shift(30),
    series: [
      [-244, 2, ''],
      [-182, 4, ''],
      [-122, 6, ''],
      [-62, 8, ''],
      [-9, 9, ''],
    ],
  },
  {
    id: 'o_site',
    projectId: 'p_studio',
    title: 'Site en ligne',
    description: 'Trois études de cas et une page contact.',
    metric: 'check',
    unit: '',
    start: 0,
    target: 1,
    deadline: shift(-62),
    series: [[-76, 1, 'En ligne un jeudi soir.']],
  },
  {
    id: 'o_client',
    projectId: 'p_studio',
    title: 'Premier client signé',
    description: "Le devis part, le virement aussi.",
    metric: 'number',
    unit: 'client',
    start: 0,
    target: 1,
    deadline: shift(40),
    series: [],
  },
  // Apprendre le suédois
  {
    id: 'o_vocab',
    projectId: 'p_suede',
    title: 'Mots de vocabulaire appris',
    description: '',
    metric: 'number',
    unit: 'mots',
    start: 0,
    target: 2000,
    deadline: shift(90),
    series: [
      [-262, 220, ''],
      [-202, 480, ''],
      [-142, 700, ''],
      [-82, 950, ''],
      [-14, 1240, ''],
    ],
  },
  {
    id: 'o_listen',
    projectId: 'p_suede',
    title: "Séances d'écoute",
    description: 'Un podcast court par jour, avec les sous-titres quand il faut.',
    metric: 'number',
    unit: 'séances',
    start: 0,
    target: 120,
    deadline: shift(90),
    series: [
      [-262, 12, ''],
      [-202, 24, ''],
      [-142, 38, ''],
      [-82, 50, ''],
      [-14, 63, ''],
    ],
  },
  {
    id: 'o_talk',
    projectId: 'p_suede',
    title: 'Tenir 10 minutes de conversation',
    description: 'Au téléphone, sans passer par l’anglais.',
    metric: 'check',
    unit: '',
    start: 0,
    target: 1,
    deadline: shift(120),
    series: [],
  },
];

function progress(o) {
  if (o.metric === 'check') return o.current >= 1 ? 1 : 0;
  const span = o.target - o.start;
  if (span === 0) return o.current >= o.target ? 1 : 0;
  return Math.min(1, Math.max(0, (o.current - o.start) / span));
}

export function buildSeed() {
  const objectives = [];
  const checkins = [];
  let c = 0;

  for (const raw of rawObjectives) {
    const { series = [], ...rest } = raw;
    const points = [...series].sort((a, b) => a[0] - b[0]);
    const firstDaysAgo = points.length ? Math.abs(points[0][0]) : 300;
    const objective = {
      ...rest,
      current: points.length ? points[points.length - 1][1] : rest.start,
      createdAt: shift(-firstDaysAgo),
      completedAt: null,
    };
    if (progress(objective) >= 1) {
      objective.completedAt = shift(points.length ? points[points.length - 1][0] : -firstDaysAgo);
    }
    objectives.push(objective);

    let previous = objective.start;
    for (const [daysAgo, value, note] of points) {
      const date = shift(daysAgo);
      checkins.push({
        id: `c_seed_${++c}`,
        objectiveId: objective.id,
        projectId: objective.projectId,
        date,
        value,
        delta: Math.round((value - previous) * 100) / 100,
        note: note || '',
        createdAt: `${date}T12:00:00.000Z`,
      });
      previous = value;
    }
  }

  return { projects, objectives, checkins };
}

export { DAY };

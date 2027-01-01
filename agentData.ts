/**
 * Build-time only: the small machine-readable surface for AI assistants and personal agents that
 * look things up for people ("is there a litter available", "what breed, where, how do I enquire").
 *
 *   /agent.json          manifest: who we are, how to reach us, and what the files below contain
 *   /agent/litters.json  current, planned and past litters and the puppies available right now
 *   /agent/dogs.json     the kennel's dogs with their show results and health test results
 *
 * Imported by entry-server.tsx (the SSR bundle) and written by scripts/prerender.mjs; never part
 * of the browser bundle. Like structuredData.ts, everything is derived from the data the pages
 * render (constants.ts, utils/i18n/*.ts, routes.ts), so these files cannot drift from the site.
 * Keep them honest: nothing that the site itself does not publish (no prices, no buyers, no
 * street address). The paths are fixed: fetches of them are counted outside this repository, so
 * do not rename them and do not add any tracking here.
 */
import {
  AVAILABLE_PUPPIES,
  CONTACT_EMAIL,
  CONTACT_PHONE,
  CONTACT_WHATSAPP,
  DOGS,
  KENNEL,
  LITTERS,
  LITTERS_UPDATED,
  SITE_NAME,
  SOCIAL_FACEBOOK,
  SOCIAL_INSTAGRAM,
} from './constants';
import { LANGUAGES, SITE_URL, absoluteUrl, routePath, type Language, type RouteId } from './routes';
import { translate } from './context/LanguageContext';
import { BUILD_DATE, confirmedLitterValues, fill, formatMonth, getUpcomingLitter, isConfirmedLitter } from './utils/litters';
import type { Litter } from './types';

type JsonObject = Record<string, unknown>;

/** Site-relative paths of the generated files (fixed, see the note above). */
export const AGENT_PATHS = {
  manifest: '/agent.json',
  litters: '/agent/litters.json',
  dogs: '/agent/dogs.json',
} as const;

/** The same value for every site language: { en: …, bg: … }. */
const perLanguage = <T>(value: (lang: Language) => T): Record<Language, T> =>
  Object.fromEntries(LANGUAGES.map((lang) => [lang, value(lang)])) as Record<Language, T>;

const text = (key: string) => perLanguage((lang) => translate(lang, key));

const pageUrls = (id: RouteId, search = '', hash = '') =>
  perLanguage((lang) => `${absoluteUrl(routePath(id, lang))}${search}${hash}`);

/** 'Sold Out' → 'sold_out': the key of the label the Puppies page shows (puppies.status.*). */
const statusKey = (status: Litter['status']): string => status.toLowerCase().replace(/ /g, '_');

/** Where the Puppies page lists a litter: under "Past litters" once all puppies have a home. */
const litterCategory = (status: Litter['status']): 'current' | 'planned' | 'past' =>
  status === 'Sold Out' ? 'past' : status === 'Planned' ? 'planned' : 'current';

/** /agent/litters.json: what the Puppies page shows, as data. */
export const buildAgentLitters = (): JsonObject => {
  const upcoming = getUpcomingLitter(BUILD_DATE);
  // Same rule as pages/Puppies.tsx.
  const hasAvailability = AVAILABLE_PUPPIES.length > 0 || LITTERS.some((litter) => litter.status !== 'Sold Out');

  const litters: JsonObject[] = LITTERS.map((litter) => ({
    id: litter.id,
    category: litterCategory(litter.status),
    name: text(`puppies.litters.${litter.translationKey}.name`),
    status: litter.status,
    statusLabel: text(`puppies.status.${statusKey(litter.status)}`),
    sire: litter.sire,
    dam: litter.dam,
    whelpDate: litter.whelpDate,
    goHomeDate: litter.goHomeDate,
    puppiesCount: litter.puppiesCount,
    description: text(`puppies.litters.${litter.translationKey}.description`),
    url: pageUrls('puppies'),
    // The page offers "Inquire" only while a litter is not fully homed.
    enquiryUrl: litter.status === 'Sold Out' ? null : pageUrls('contact', `?litter=${encodeURIComponent(litter.id)}`),
  }));

  // The site announces one planned litter: the next one whose expected month has not passed.
  if (upcoming) {
    litters.push({
      id: upcoming.id,
      category: 'planned',
      status: 'Planned',
      statusLabel: text('puppies.status.planned'),
      expectedMonth: upcoming.expectedMonth,
      sire: upcoming.sire ?? null,
      dam: upcoming.dam ?? null,
      // Only once the pregnancy is confirmed (see PlannedLitter in types.ts).
      ...(isConfirmedLitter(upcoming)
        ? {
            confirmed: true,
            name: upcoming.name,
            expectedDate: upcoming.expectedDate,
            expectedGoHomeDate: upcoming.goHomeDate,
          }
        : {}),
      url: pageUrls('puppies'),
      enquiryUrl: pageUrls('contact', '?interest=waitlist'),
    });
  }

  return {
    kennel: SITE_NAME,
    updated: BUILD_DATE,
    littersChecked: LITTERS_UPDATED,
    url: pageUrls('puppies'),
    availability: {
      availablePuppiesCount: AVAILABLE_PUPPIES.length,
      hasAvailability,
      // The notice the Puppies page shows when there is nothing available (null otherwise).
      notice: hasAvailability
        ? null
        : perLanguage((lang) =>
            isConfirmedLitter(upcoming)
              ? fill(translate(lang, 'puppies.confirmed_title'), confirmedLitterValues(upcoming, lang))
              : upcoming
                ? fill(translate(lang, 'puppies.none_available_title'), { month: formatMonth(upcoming.expectedMonth, lang) })
                : translate(lang, 'puppies.none_available_title_no_litter'),
          ),
      waitlistUrl: pageUrls('contact', '?interest=waitlist'),
    },
    litters,
    availablePuppies: AVAILABLE_PUPPIES.map((puppy) => ({
      id: puppy.id,
      name: puppy.name,
      litterId: puppy.litterId,
      sex: puppy.gender,
      status: 'Available',
      statusLabel: text('puppies.status.available'),
      color: puppy.color,
      description: puppy.description,
      url: pageUrls('puppies'),
      enquiryUrl: pageUrls('contact', `?litter=${encodeURIComponent(puppy.litterId)}&puppy=${encodeURIComponent(puppy.id)}`),
    })),
  };
};

/** /agent/dogs.json: what the Our Dogs page shows, as data. */
export const buildAgentDogs = (): JsonObject => ({
  kennel: SITE_NAME,
  updated: BUILD_DATE,
  url: pageUrls('dogs'),
  dogs: DOGS.map((dog) => ({
    id: dog.id,
    name: text(`dogs.profiles.${dog.id}.name`),
    registeredName: dog.registeredName,
    breed: dog.breed,
    sex: dog.gender,
    role: dog.gender === 'Male' ? 'sire' : 'dam',
    // Only once it is confirmed from the pedigree (see the Dog type).
    ...(dog.dob ? { dateOfBirth: dog.dob } : {}),
    description: text(`dogs.profiles.${dog.id}.description`),
    titles: perLanguage((lang) => {
      const prizes = translate(lang, `dogs.profiles.${dog.id}.prizes`) as unknown;
      return Array.isArray(prizes) ? (prizes as string[]) : [];
    }),
    healthResults: dog.healthResults.map((result) => ({
      test: result.test,
      testName: text(`health.tests.${result.test}.name`),
      status: result.status,
      statusLabel: text(`health.status.${result.status}`),
      value: result.value ?? null,
    })),
    image: absoluteUrl(dog.image),
    url: pageUrls('dogs', '', `#${dog.id}`),
  })),
});

/** /agent.json: the manifest. Describes the two files above; claims no standard. */
export const buildAgentManifest = (): JsonObject => ({
  name: SITE_NAME,
  alternateNames: ['Stella Maris', KENNEL.nameBg, `Развъдник ${KENNEL.nameBg}`],
  description: text('footer.description'),
  breed: [...new Set(DOGS.map((dog) => dog.breed))].join(', '),
  location: text('footer.location'),
  registration: text('footer.registration'),
  url: `${SITE_URL}/`,
  languages: [...LANGUAGES],
  updated: BUILD_DATE,
  contact: {
    email: CONTACT_EMAIL,
    phone: CONTACT_PHONE,
    whatsapp: CONTACT_WHATSAPP,
    hours: text('contact.hours'),
    visits: text('contact.visits'),
    contactPage: pageUrls('contact'),
    waitlistForm: pageUrls('contact', '?interest=waitlist'),
    facebook: SOCIAL_FACEBOOK,
    instagram: SOCIAL_INSTAGRAM,
  },
  notes: [
    'Static files, generated when the site is built from the same data as its pages. `updated` is the build date.',
    'Texts that exist in both site languages are objects keyed by language code ("en", "bg").',
    'Price, deposit and the other terms are not published on the site; the kennel explains them personally (see the contact page).',
  ],
  endpoints: [
    {
      id: 'litters',
      url: absoluteUrl(AGENT_PATHS.litters),
      method: 'GET',
      format: 'application/json',
      description: 'Current, planned and past litters and the puppies available right now, as shown on the Puppies page.',
      humanPage: pageUrls('puppies'),
      fields: {
        updated: 'Date these files were generated (YYYY-MM-DD).',
        littersChecked: 'Date the kennel last checked the litter information; the "Last updated" date on the Puppies page.',
        'availability.availablePuppiesCount': 'Number of puppies listed as available right now (the length of availablePuppies).',
        'availability.hasAvailability': 'true if a puppy is available or a litter is not yet fully homed.',
        'availability.notice': 'The notice the Puppies page shows when nothing is available; null otherwise.',
        'availability.waitlistUrl': 'Contact form with "Puppy waitlist" preselected.',
        'litters[].id': 'Stable id of the litter.',
        'litters[].category': '"current" (born, not all puppies homed), "planned" (not born yet) or "past" (all puppies homed).',
        'litters[].status': 'Status as kept by the kennel: "Planned", "Born", "Available" or "Sold Out".',
        'litters[].statusLabel': 'The status as worded on the site ("Sold Out" is shown as "All homed").',
        'litters[].sire / litters[].dam': 'Father and mother. null for a planned litter until the pairing is confirmed.',
        'litters[].whelpDate': 'Date of birth (YYYY-MM-DD). Born litters only.',
        'litters[].goHomeDate': 'Date from which the puppies go to their homes (YYYY-MM-DD). Born litters only.',
        'litters[].puppiesCount': 'Number of puppies born. Born litters only.',
        'litters[].expectedMonth': 'Expected month of birth (YYYY-MM). Planned litters only; the site stops announcing a planned litter once that month has passed.',
        'litters[].confirmed': 'true once the pregnancy of a planned litter is confirmed; absent otherwise. Planned litters only.',
        'litters[].expectedDate': 'Expected date of birth (YYYY-MM-DD), an estimate. Confirmed planned litters only.',
        'litters[].expectedGoHomeDate': 'Date from which the puppies are expected to be ready for their homes (YYYY-MM-DD), an estimate. Confirmed planned litters only.',
        'litters[].url': 'The page for people that shows this litter.',
        'litters[].enquiryUrl': 'Contact form preset for this litter (the waitlist for a planned one); null once all puppies are homed.',
        'availablePuppies[]': 'Puppies listed as available: id, name, litterId (an id in litters[]), sex, color, description, url, enquiryUrl. Empty when none are available.',
      },
    },
    {
      id: 'dogs',
      url: absoluteUrl(AGENT_PATHS.dogs),
      method: 'GET',
      format: 'application/json',
      description: "The kennel's dogs with their show titles and health test results, as shown on the Our Dogs page.",
      humanPage: pageUrls('dogs'),
      fields: {
        updated: 'Date these files were generated (YYYY-MM-DD).',
        'dogs[].id': 'Stable id of the dog; also the anchor of its section on the Our Dogs page.',
        'dogs[].name': 'Call name.',
        'dogs[].registeredName': 'Registered (pedigree) name.',
        'dogs[].sex / dogs[].role': '"Male" (role "sire") or "Female" (role "dam").',
        'dogs[].dateOfBirth': 'Date of birth (YYYY-MM-DD); present only when the site publishes it.',
        'dogs[].description': "The dog's description from the Our Dogs page.",
        'dogs[].titles': 'Show titles and results as listed on the Our Dogs page.',
        'dogs[].healthResults[]': 'test (key), testName, status ("clear", "carrier": one copy of a recessive variant, the dog itself is not affected, or "graded": see value), statusLabel, value (the result as recorded, e.g. a genotype "N/N" or a hip grade "A"; null if none).',
        'dogs[].image': 'Photo of the dog.',
        'dogs[].url': "The dog's section on the Our Dogs page.",
      },
    },
  ],
  enquiry: {
    description: 'To ask about a puppy or join the waitlist, use the contact form (choose "Puppy waitlist"), email or WhatsApp.',
    url: pageUrls('contact'),
  },
  related: {
    llmsTxt: `${SITE_URL}/llms.txt`,
    llmsFullTxt: `${SITE_URL}/llms-full.txt`,
  },
});

export interface AgentFile {
  /** Output file relative to dist/, with forward slashes, e.g. 'agent/litters.json'. */
  file: string;
  json: string;
}

const serialize = (data: JsonObject): string => `${JSON.stringify(data, null, 2)}\n`;

/** The files scripts/prerender.mjs writes into dist/. */
export const buildAgentFiles = (): AgentFile[] => [
  { file: AGENT_PATHS.manifest.slice(1), json: serialize(buildAgentManifest()) },
  { file: AGENT_PATHS.litters.slice(1), json: serialize(buildAgentLitters()) },
  { file: AGENT_PATHS.dogs.slice(1), json: serialize(buildAgentDogs()) },
];

const isObject = (value: unknown): value is JsonObject => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Check the generated files as they are on disk against the site's data. `read` returns the
 * contents of a file in dist/ (e.g. 'agent/litters.json') or null if it does not exist.
 * Returns the problems found (empty when all is well). Run by scripts/prerender.mjs right after
 * writing the files (so a bad file fails `npm run build`) and again by scripts/check-dist.mjs.
 */
export const checkAgentFiles = (read: (file: string) => string | null): string[] => {
  const problems: string[] = [];
  const parse = (path: string): JsonObject | null => {
    const file = path.slice(1);
    const raw = read(file);
    if (raw === null || raw.trim() === '') {
      problems.push(`missing or empty: dist/${file}`);
      return null;
    }
    try {
      const data: unknown = JSON.parse(raw);
      if (isObject(data)) return data;
      problems.push(`dist/${file} is not a JSON object`);
    } catch (error) {
      problems.push(`dist/${file} is not valid JSON: ${(error as Error).message}`);
    }
    return null;
  };
  const list = (data: JsonObject, key: string, file: string): JsonObject[] => {
    const value = data[key];
    if (Array.isArray(value) && value.every(isObject)) return value;
    problems.push(`dist/${file}: "${key}" is not a list of objects`);
    return [];
  };

  const manifest = parse(AGENT_PATHS.manifest);
  const litters = parse(AGENT_PATHS.litters);
  const dogs = parse(AGENT_PATHS.dogs);

  if (manifest) {
    const file = AGENT_PATHS.manifest.slice(1);
    const urls = list(manifest, 'endpoints', file).map((endpoint) => endpoint.url);
    for (const path of [AGENT_PATHS.litters, AGENT_PATHS.dogs]) {
      if (!urls.includes(absoluteUrl(path))) problems.push(`dist/${file}: no endpoint for ${path}`);
    }
    for (const url of urls) {
      if (url !== absoluteUrl(AGENT_PATHS.litters) && url !== absoluteUrl(AGENT_PATHS.dogs)) {
        problems.push(`dist/${file}: endpoint ${String(url)} is not a generated file`);
      }
    }
  }

  if (litters) {
    const file = AGENT_PATHS.litters.slice(1);
    const upcoming = getUpcomingLitter(BUILD_DATE);
    const listed = list(litters, 'litters', file);
    const ids = listed.map((litter) => litter.id);
    if (new Set(ids).size !== ids.length) problems.push(`dist/${file}: a litter is listed twice`);

    for (const entry of listed) {
      const born = LITTERS.find((litter) => litter.id === entry.id);
      if (born) {
        // The facts must be the ones in constants.ts, not just the id.
        for (const key of ['sire', 'dam', 'whelpDate', 'goHomeDate', 'status', 'puppiesCount'] as const) {
          if (entry[key] !== born[key]) {
            problems.push(`dist/${file}: litter ${born.id} has ${key} ${JSON.stringify(entry[key])}, the site's data says ${JSON.stringify(born[key])}`);
          }
        }
      } else if (upcoming && entry.id === upcoming.id) {
        if (entry.expectedMonth !== upcoming.expectedMonth) {
          problems.push(`dist/${file}: planned litter ${upcoming.id} has expectedMonth ${JSON.stringify(entry.expectedMonth)}, the site's data says "${upcoming.expectedMonth}"`);
        }
      } else {
        problems.push(`dist/${file}: lists litter ${JSON.stringify(entry.id)}, which the site's data (LITTERS, upcoming PLANNED_LITTERS in constants.ts) does not contain`);
      }
    }
    for (const expected of [...LITTERS.map((litter) => litter.id), ...(upcoming ? [upcoming.id] : [])]) {
      if (!ids.includes(expected)) problems.push(`dist/${file}: litter ${expected} is on the site but not in the file`);
    }

    const puppies = list(litters, 'availablePuppies', file);
    for (const entry of puppies) {
      const puppy = AVAILABLE_PUPPIES.find((p) => p.id === entry.id);
      if (!puppy) {
        problems.push(`dist/${file}: lists puppy ${JSON.stringify(entry.id)}, which the site's data (AVAILABLE_PUPPIES in constants.ts) does not contain`);
      } else if (entry.litterId !== puppy.litterId) {
        problems.push(`dist/${file}: puppy ${puppy.id} has litterId ${JSON.stringify(entry.litterId)}, the site's data says "${puppy.litterId}"`);
      }
    }
    if (puppies.length !== AVAILABLE_PUPPIES.length) {
      problems.push(`dist/${file}: ${puppies.length} available puppies, the site's data has ${AVAILABLE_PUPPIES.length}`);
    }
  }

  if (dogs) {
    const file = AGENT_PATHS.dogs.slice(1);
    const ids = list(dogs, 'dogs', file).map((dog) => dog.id);
    for (const id of ids) {
      if (!DOGS.some((dog) => dog.id === id)) {
        problems.push(`dist/${file}: lists dog ${JSON.stringify(id)}, which the site's data (DOGS in constants.ts) does not contain`);
      }
    }
    for (const dog of DOGS) {
      if (!ids.includes(dog.id)) problems.push(`dist/${file}: dog ${dog.id} is on the site but not in the file`);
    }
  }

  // Agents must be allowed to fetch the files, and JSON does not belong in the sitemap.
  const robots = read('robots.txt');
  if (robots !== null) {
    const disallowed = [...robots.matchAll(/^\s*Disallow:\s*(\S+)/gim)].map((match) => match[1]);
    for (const path of Object.values(AGENT_PATHS)) {
      const rule = disallowed.find((prefix) => path.startsWith(prefix.replace(/\*.*$/, '')));
      if (rule) problems.push(`robots.txt disallows ${path} (Disallow: ${rule})`);
    }
  }
  const sitemap = read('sitemap.xml');
  if (sitemap !== null && /<loc>[^<]*\.json<\/loc>/.test(sitemap)) problems.push('sitemap.xml lists a JSON file');

  return problems;
};

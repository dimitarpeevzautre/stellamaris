import { beforeAll, describe, expect, it } from 'vitest';
import { AGENT_PATHS, buildAgentDogs, buildAgentFiles, buildAgentLitters, buildAgentManifest, checkAgentFiles } from '../agentData';
import { AVAILABLE_PUPPIES, CONTACT_EMAIL, CONTACT_PHONE, DOGS, LITTERS } from '../constants';
import { buildLlmsTxt } from '../structuredData';
import { buildSitemap } from '../seo';
import { BUILD_DATE, getUpcomingLitter } from '../utils/litters';
import { registerTranslations } from '../utils/translations';
import en from '../utils/i18n/en';
import bg from '../utils/i18n/bg';

beforeAll(() => {
  // As in entry-server.tsx: the prerender has both text tables loaded.
  registerTranslations('en', en);
  registerTranslations('bg', bg);
});

type Entry = Record<string, unknown>;

/** The generated files as scripts/prerender.mjs writes them, keyed by their path in dist/. */
const generated = (): Map<string, string> =>
  new Map([
    ...buildAgentFiles().map(({ file, json }): [string, string] => [file, json]),
    ['robots.txt', 'User-agent: *\nAllow: /\n'],
    ['sitemap.xml', buildSitemap(() => BUILD_DATE)],
  ]);
const check = (files: Map<string, string>) => checkAgentFiles((file) => files.get(file) ?? null);
const withLitters = (change: (data: { litters: Entry[]; availablePuppies: Entry[] }) => void): Map<string, string> => {
  const files = generated();
  const data = JSON.parse(files.get('agent/litters.json') as string);
  change(data);
  return files.set('agent/litters.json', JSON.stringify(data));
};

describe('agent JSON files', () => {
  it('lists exactly the litters and puppies the site publishes', () => {
    const data = buildAgentLitters();
    const upcoming = getUpcomingLitter(BUILD_DATE);
    expect((data.litters as Entry[]).map((l) => l.id)).toEqual([...LITTERS.map((l) => l.id), ...(upcoming ? [upcoming.id] : [])]);
    expect((data.availablePuppies as Entry[]).map((p) => p.id)).toEqual(AVAILABLE_PUPPIES.map((p) => p.id));
    for (const litter of LITTERS) {
      expect((data.litters as Entry[]).find((l) => l.id === litter.id)).toMatchObject({
        sire: litter.sire,
        dam: litter.dam,
        whelpDate: litter.whelpDate,
        goHomeDate: litter.goHomeDate,
        status: litter.status,
        puppiesCount: litter.puppiesCount,
      });
    }
  });

  it('lists the dogs of the Our Dogs page', () => {
    const dogs = buildAgentDogs().dogs as Entry[];
    expect(dogs.map((d) => d.id)).toEqual(DOGS.map((d) => d.id));
    expect(dogs.map((d) => d.registeredName)).toEqual(DOGS.map((d) => d.registeredName));
  });

  it('describes both files in the manifest, with the published contact details', () => {
    const manifest = buildAgentManifest();
    expect((manifest.endpoints as Entry[]).map((e) => e.url)).toEqual([
      `https://stellamaris.dog${AGENT_PATHS.litters}`,
      `https://stellamaris.dog${AGENT_PATHS.dogs}`,
    ]);
    expect(manifest.contact).toMatchObject({ email: CONTACT_EMAIL, phone: CONTACT_PHONE });
    expect(manifest.updated).toBe(BUILD_DATE);
  });

  it('publishes no prices', () => {
    for (const { json } of buildAgentFiles()) expect(json).not.toMatch(/€|\bEUR\b|\bBGN\b|лв/);
  });

  it('is linked from llms.txt and kept out of the sitemap', () => {
    const txt = buildLlmsTxt();
    for (const path of Object.values(AGENT_PATHS)) expect(txt).toContain(`https://stellamaris.dog${path}`);
    expect(buildSitemap(() => BUILD_DATE)).not.toContain('.json');
  });
});

describe('checkAgentFiles', () => {
  it('passes for the files as generated', () => {
    expect(check(generated())).toEqual([]);
  });

  it('reports a missing file and invalid JSON', () => {
    const missing = generated();
    missing.delete('agent/litters.json');
    expect(check(missing)).toEqual(['missing or empty: dist/agent/litters.json']);
    expect(check(generated().set('agent.json', '{ "name": '))[0]).toContain('dist/agent.json is not valid JSON');
  });

  it('reports a litter, puppy or dog that the site data does not contain', () => {
    expect(check(withLitters((data) => data.litters.push({ id: 'litter-1999-may' })))[0]).toContain('lists litter "litter-1999-may"');
    expect(check(withLitters((data) => data.availablePuppies.push({ id: 'ghost', litterId: LITTERS[0].id })))[0]).toContain('lists puppy "ghost"');
    const files = generated();
    files.set('agent/dogs.json', JSON.stringify({ dogs: [...DOGS.map((d) => ({ id: d.id })), { id: 'rex' }] }));
    expect(check(files)[0]).toContain('lists dog "rex"');
  });

  it('reports litter facts that differ from the site data, and a litter left out', () => {
    expect(check(withLitters((data) => { data.litters[0].whelpDate = '2020-01-01'; }))[0]).toContain('has whelpDate "2020-01-01"');
    expect(check(withLitters((data) => { data.litters.shift(); }))[0]).toContain('is on the site but not in the file');
  });

  it('reports a robots.txt that blocks the files', () => {
    expect(check(generated().set('robots.txt', 'User-agent: *\nDisallow: /agent\n'))).toHaveLength(3);
    expect(check(generated().set('robots.txt', 'User-agent: *\nDisallow: /private/\n'))).toEqual([]);
  });
});

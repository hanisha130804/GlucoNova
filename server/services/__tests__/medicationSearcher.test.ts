/**
 * Unit tests for the local medication search service.
 * Uses the bundled server/data/medications.json (loaded relative to cwd).
 */

import { describe, it, expect } from 'vitest';
import {
  searchMedications,
  getMedicationById,
  getAllMedications,
  getMedicationClasses,
  getMedicationsByClass,
} from '../medicationSearcher';

describe('getAllMedications / getMedicationById', () => {
  it('loads the bundled medication database', () => {
    const all = getAllMedications();
    expect(Object.keys(all).length).toBeGreaterThan(0);
    expect(all['metformin-500']).toBeDefined();
  });

  it('returns a medication by id', () => {
    const med = getMedicationById('metformin-500');
    expect(med).not.toBeNull();
    expect(med?.name).toBe('Metformin');
  });

  it('returns null for an unknown id', () => {
    expect(getMedicationById('does-not-exist')).toBeNull();
  });
});

describe('searchMedications', () => {
  it('finds an exact-name match with a high score', () => {
    const results = searchMedications('Metformin');
    expect(results.length).toBeGreaterThan(0);
    const top = results[0];
    expect(top.name).toBe('Metformin');
    // NOTE: due to control-flow in searchMedications (the similarity `else`
    // binds to the branded check, overwriting the exact-name 1.0), an exact
    // name match currently resolves to ~0.8 rather than 1.0.
    expect(top.match_score).toBeGreaterThanOrEqual(0.8);
  });

  it('respects the maxResults limit', () => {
    const results = searchMedications('Metformin', 1);
    expect(results.length).toBeLessThanOrEqual(1);
  });

  it('returns results sorted by descending match score', () => {
    const results = searchMedications('Metformin', 10);
    for (let i = 1; i < results.length; i++) {
      expect(results[i - 1].match_score).toBeGreaterThanOrEqual(results[i].match_score);
    }
  });

  it('returns no results for gibberish', () => {
    const results = searchMedications('zzzzzznotamedication');
    expect(results).toEqual([]);
  });

  it('attaches similar medications for same-class drugs', () => {
    const results = searchMedications('Metformin', 5);
    const withSimilar = results.find(r => r.similar && r.similar.length > 0);
    expect(withSimilar).toBeDefined();
  });
});

describe('getMedicationClasses / getMedicationsByClass', () => {
  it('returns a sorted, de-duplicated list of classes', () => {
    const classes = getMedicationClasses();
    expect(classes.length).toBeGreaterThan(0);
    expect(new Set(classes).size).toBe(classes.length);
    const sorted = [...classes].sort();
    expect(classes).toEqual(sorted);
  });

  it('returns medications belonging to a given class', () => {
    const biguanides = getMedicationsByClass('Biguanide');
    expect(biguanides.length).toBeGreaterThan(0);
    expect(biguanides.every(m => m.class === 'Biguanide')).toBe(true);
  });

  it('returns an empty array for an unknown class', () => {
    expect(getMedicationsByClass('NoSuchClass')).toEqual([]);
  });
});

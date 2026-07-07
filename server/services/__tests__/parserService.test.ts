/**
 * Unit tests for the ensemble medical-report parser (parserService.consolidate).
 * Exercises regex extraction, unit normalization/conversion, sanity clamping,
 * and the ML-vs-regex-vs-fallback ensemble precedence logic.
 */

import { describe, it, expect } from 'vitest';
import { consolidate } from '../parserService';

describe('consolidate - regex extraction from raw text', () => {
  it('extracts name, weight, height, glucose and carbs from plain text', async () => {
    const raw_text = [
      'Patient Name: John Doe',
      'Weight: 70 kg',
      'Height: 175 cm',
      'Glucose: 120 mg/dL',
      'Carbs: 45 g',
      'HbA1c: 7.2%',
    ].join('\n');

    const result = await consolidate({ raw_text });

    expect(result.name.value).toBe('John Doe');
    expect(result.name.source).toBe('regex');
    expect(result.weight_kg.value).toBe(70);
    expect(result.height_cm.value).toBe(175);
    expect(result.glucose_mgdl.value).toBe(120);
    expect(result.carbs_g.value).toBe(45);
    expect(result.a1c_percent.value).toBeCloseTo(7.2, 1);
  });

  it('caps regex confidence at 0.85', async () => {
    const result = await consolidate({ raw_text: 'Name: Jane Smith' });
    expect(result.name.value).toBe('Jane Smith');
    expect(result.name.confidence).toBeLessThanOrEqual(0.85);
  });

  it('falls back to ocr_text when raw_text is missing', async () => {
    const result = await consolidate({ ocr_text: 'Weight: 80kg' });
    expect(result.weight_kg.value).toBe(80);
  });
});

describe('consolidate - unit conversion & sanity clamping', () => {
  it('converts pounds to kilograms', async () => {
    const result = await consolidate({ raw_text: 'Weight: 154 lbs' });
    // 154 * 0.453592 ~= 69.9
    expect(result.weight_kg.value).toBeCloseTo(69.9, 0);
  });

  it('converts mmol/L glucose to mg/dL', async () => {
    const result = await consolidate({ raw_text: 'Glucose: 6.7 mmol/L' });
    // 6.7 * 18 = 120.6 -> rounded 121
    expect(result.glucose_mgdl.value).toBe(121);
  });

  it('rejects out-of-range weight (sanity check)', async () => {
    const result = await consolidate({ raw_text: 'Weight: 5 kg' });
    expect(result.weight_kg.value).toBeNull();
    expect(result.weight_kg.source).toBe('fallback');
  });

  it('rejects out-of-range glucose (sanity check)', async () => {
    const result = await consolidate({ raw_text: 'Glucose: 900 mg/dL' });
    expect(result.glucose_mgdl.value).toBeNull();
  });
});

describe('consolidate - DOB normalization', () => {
  it('normalizes DD/MM/YYYY-style dates to YYYY-MM-DD', async () => {
    const result = await consolidate({ raw_text: 'Date of Birth: 05/12/1990' });
    expect(result.dob.value).toBe('1990-12-05');
  });

  it('normalizes ISO-like dates', async () => {
    const result = await consolidate({ raw_text: 'DOB: 1985-3-9' });
    expect(result.dob.value).toBe('1985-03-09');
  });
});

describe('consolidate - ensemble precedence', () => {
  it('prefers high-confidence ML values over regex', async () => {
    const result = await consolidate({
      raw_text: 'Name: Regex Name',
      name: { value: 'ML Name', confidence: 0.9 },
    });
    expect(result.name.value).toBe('ML Name');
    expect(result.name.source).toBe('ml');
    expect(result.name.sources).toEqual(['ml']);
  });

  it('ignores low-confidence ML values and uses regex fallback', async () => {
    const result = await consolidate({
      raw_text: 'Name: Regex Name',
      name: { value: 'ML Name', confidence: 0.3 },
    });
    expect(result.name.value).toBe('Regex Name');
    expect(result.name.source).toBe('regex');
  });

  it('returns fallback field when nothing matches', async () => {
    const result = await consolidate({ raw_text: 'no useful data here' });
    expect(result.glucose_mgdl.value).toBeNull();
    expect(result.glucose_mgdl.source).toBe('fallback');
    expect(result.glucose_mgdl.confidence).toBe(0);
    expect(result.glucose_mgdl.sources).toEqual([]);
  });

  it('truncates raw_text to 1000 chars in the result', async () => {
    const long = 'x'.repeat(2000);
    const result = await consolidate({ raw_text: long });
    expect(result.raw_text.length).toBe(1000);
  });

  it('handles empty input gracefully', async () => {
    const result = await consolidate({});
    expect(result.raw_text).toBe('');
    expect(result.name.value).toBeNull();
  });
});

describe('consolidate - name filtering', () => {
  it('rejects header-like non-name values', async () => {
    const result = await consolidate({ raw_text: 'Name: Report' });
    expect(result.name.value).toBeNull();
  });
});

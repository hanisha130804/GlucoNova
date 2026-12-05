/**
 * Unit tests for the multi-format parser front-end:
 * text extraction/format detection, the full plain-text parse pipeline,
 * and completeness validation of parsed results.
 */

import { describe, it, expect } from 'vitest';
import {
  extractTextFromInput,
  parsePatientData,
  validateParsedData,
  type ParseResult,
} from '../multiFormatParser';

describe('extractTextFromInput', () => {
  it('returns plain text input unchanged', async () => {
    const text = await extractTextFromInput({ rawText: 'hello world' });
    expect(text).toBe('hello world');
  });

  it('throws when no input is provided', async () => {
    await expect(extractTextFromInput({})).rejects.toThrow(/No input provided/);
  });

  it('throws a not-implemented error for image uploads', async () => {
    await expect(
      extractTextFromInput({ fileBuffer: Buffer.from('x'), fileType: 'image/png' })
    ).rejects.toThrow(/OCR not yet implemented/);
  });

  it('throws for unsupported file types', async () => {
    await expect(
      extractTextFromInput({ fileBuffer: Buffer.from('x'), fileType: 'application/zip' })
    ).rejects.toThrow(/Unsupported file type/);
  });
});

describe('parsePatientData (plain text pipeline)', () => {
  it('parses fields from plain text via the consolidate pipeline', async () => {
    const result = await parsePatientData({
      rawText: 'Name: Alice Brown\nWeight: 65 kg\nGlucose: 110 mg/dL',
    });
    expect(result.name.value).toBe('Alice Brown');
    expect(result.weight_kg.value).toBe(65);
    expect(result.glucose_mgdl.value).toBe(110);
  });

  it('returns an empty result for whitespace-only text', async () => {
    const result = await parsePatientData({ rawText: '   \n  ' });
    expect(result.name.value).toBeNull();
    expect(result.name.source).toBe('fallback');
  });
});

describe('validateParsedData', () => {
  const makeField = (value: any, confidence: number) => ({
    value,
    confidence,
    source: 'regex',
  });

  it('flags all missing critical fields as incomplete', () => {
    const result = {
      name: makeField(null, 0),
      dob: makeField(null, 0),
      weight_kg: makeField(null, 0),
      height_cm: makeField(null, 0),
      glucose_mgdl: makeField(null, 0),
      carbs_g: makeField(null, 0),
    } as unknown as ParseResult;

    const validation = validateParsedData(result);
    expect(validation.isComplete).toBe(false);
    expect(validation.missingCritical).toEqual([
      'name',
      'dob',
      'weight_kg',
      'height_cm',
      'glucose_mgdl',
    ]);
  });

  it('marks complete when all critical fields present with good confidence', () => {
    const result = {
      name: makeField('Bob', 0.9),
      dob: makeField('1990-01-01', 0.9),
      weight_kg: makeField(70, 0.9),
      height_cm: makeField(175, 0.9),
      glucose_mgdl: makeField(120, 0.9),
      carbs_g: makeField(45, 0.9),
    } as unknown as ParseResult;

    const validation = validateParsedData(result);
    expect(validation.isComplete).toBe(true);
    expect(validation.missingCritical).toEqual([]);
    expect(validation.requiresReview).toBe(false);
  });

  it('flags low-confidence present fields as requiring review', () => {
    const result = {
      name: makeField('Bob', 0.4),
      dob: makeField('1990-01-01', 0.9),
      weight_kg: makeField(70, 0.9),
      height_cm: makeField(175, 0.9),
      glucose_mgdl: makeField(120, 0.9),
      carbs_g: makeField(45, 0.9),
    } as unknown as ParseResult;

    const validation = validateParsedData(result);
    expect(validation.isComplete).toBe(true);
    expect(validation.lowConfidenceFields).toContain('name');
    expect(validation.requiresReview).toBe(true);
  });
});

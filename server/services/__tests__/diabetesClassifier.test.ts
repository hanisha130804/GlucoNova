/**
 * Unit tests for the rule-based diabetes type classifier.
 * Covers Type 1 / Type 2 / Gestational detection, scoring edge cases,
 * BMI/age heuristics, confidence bounds, and the manual override validator.
 */

import { describe, it, expect } from 'vitest';
import { inferDiabetesType, validateDiabetesType } from '../diabetesClassifier';

describe('inferDiabetesType - Type 1 indicators', () => {
  it('classifies explicit Type 1 mention as Type 1', () => {
    const result = inferDiabetesType({ raw_text: 'Patient has Type 1 diabetes (T1D)' });
    expect(result.diabetes_type).toBe('Type 1');
    expect(result.confidence).toBeGreaterThan(0);
    expect(result.reasons).toContain('Explicit mention of Type 1 diabetes');
  });

  it('combines autoimmune, DKA and young-age signals', () => {
    const result = inferDiabetesType({
      age: 22,
      raw_text: 'Autoimmune diabetes with diabetic ketoacidosis; on insulin pump',
    });
    expect(result.diabetes_type).toBe('Type 1');
    // 30 (autoimmune) + 25 (DKA) + 15 (young age) + 10 (pump) = 80 -> 0.8
    expect(result.confidence).toBeCloseTo(0.8, 2);
  });

  it('derives age from dob when age is not provided', () => {
    const currentYear = new Date().getFullYear();
    const result = inferDiabetesType({
      dob: `${currentYear - 20}-05-01`,
      insulin_regimen: 'basal-bolus',
      raw_text: 'juvenile diabetes',
    });
    expect(result.reasons.some(r => r.includes('Young age'))).toBe(true);
  });
});

describe('inferDiabetesType - Type 2 indicators', () => {
  it('classifies explicit Type 2 mention as Type 2', () => {
    const result = inferDiabetesType({ raw_text: 'Diagnosed with Type 2 diabetes' });
    expect(result.diabetes_type).toBe('Type 2');
  });

  it('scores each distinct oral medication found', () => {
    const result = inferDiabetesType({
      medications: 'Metformin 500mg, Glipizide 5mg, Sitagliptin 100mg',
    });
    expect(result.diabetes_type).toBe('Type 2');
    expect(result.reasons.some(r => r.includes('Oral hypoglycemic medications found (3 types)'))).toBe(true);
  });

  it('uses BMI heuristic when weight and height are provided', () => {
    const result = inferDiabetesType({
      weight_kg: 100,
      height_cm: 160, // BMI ~39
      raw_text: 'Type 2 diabetes, insulin resistance',
    });
    expect(result.diabetes_type).toBe('Type 2');
    expect(result.reasons.some(r => r.includes('High BMI'))).toBe(true);
  });

  it('adds older-age reason for patients over 40', () => {
    const result = inferDiabetesType({
      age: 55,
      raw_text: 'Type 2 diabetes managed with diet control',
    });
    expect(result.reasons.some(r => r.includes('Older age'))).toBe(true);
  });
});

describe('inferDiabetesType - Gestational indicators', () => {
  it('classifies gestational diabetes', () => {
    const result = inferDiabetesType({
      raw_text: 'Gestational diabetes detected via glucose tolerance test during pregnancy',
    });
    expect(result.diabetes_type).toBe('Gestational');
    expect(result.confidence).toBeGreaterThanOrEqual(0.3);
  });
});

describe('inferDiabetesType - fallback behavior', () => {
  it('returns Unknown with zero confidence for empty input', () => {
    const result = inferDiabetesType({});
    expect(result.diabetes_type).toBe('Unknown');
    expect(result.confidence).toBe(0);
    expect(result.reasons).toContain('Insufficient data to classify diabetes type');
  });

  it('returns Unknown with reduced confidence for weak/ambiguous signals', () => {
    // Single oral med => type2Score 15 (< 30 threshold) so falls through to Unknown branch
    const result = inferDiabetesType({ medications: 'Metformin' });
    expect(result.diabetes_type).toBe('Unknown');
    expect(result.confidence).toBeGreaterThanOrEqual(0.1);
    expect(result.confidence).toBeLessThan(0.7);
  });

  it('caps confidence at 0.95 for very strong signals', () => {
    const result = inferDiabetesType({
      age: 10,
      raw_text:
        'Type 1 diabetes, autoimmune, diabetic ketoacidosis, insulin since childhood, insulin pump, cgm',
    });
    expect(result.confidence).toBeLessThanOrEqual(0.95);
  });
});

describe('validateDiabetesType', () => {
  it.each([
    ['Type 1', 'Type 1'],
    ['t1d', 'Type 1'],
    ['type 2', 'Type 2'],
    ['T2D', 'Type 2'],
    ['gestational', 'Gestational'],
    ['GDM', 'Gestational'],
    ['MODY', 'Other'],
    ['lada', 'Other'],
    ['something random', 'Unknown'],
  ])('maps %s -> %s', (input, expected) => {
    expect(validateDiabetesType(input)).toBe(expected);
  });

  it('trims and lowercases input', () => {
    expect(validateDiabetesType('   TYPE 1   ')).toBe('Type 1');
  });
});

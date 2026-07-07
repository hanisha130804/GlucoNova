/**
 * Unit tests for JWT auth/role/approval middleware and token generation.
 * Middleware is exercised with lightweight mock req/res/next objects.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Response, NextFunction } from 'express';
import {
  authMiddleware,
  roleMiddleware,
  approvalMiddleware,
  optionalAuthMiddleware,
  generateToken,
  type AuthRequest,
} from '../auth';

function mockRes() {
  const res: Partial<Response> & { statusCode?: number; body?: unknown } = {};
  res.status = vi.fn().mockImplementation((code: number) => {
    res.statusCode = code;
    return res as Response;
  });
  res.json = vi.fn().mockImplementation((payload: unknown) => {
    res.body = payload;
    return res as Response;
  });
  return res as Response & { statusCode?: number; body?: any };
}

describe('generateToken + authMiddleware', () => {
  it('generates a token that authMiddleware accepts', () => {
    const token = generateToken('user-1', 'patient', true);
    const req = { headers: { authorization: `Bearer ${token}` } } as AuthRequest;
    const res = mockRes();
    const next = vi.fn() as unknown as NextFunction;

    authMiddleware(req, res, next);

    expect(next).toHaveBeenCalledOnce();
    expect(req.user?.userId).toBe('user-1');
    expect(req.user?.role).toBe('patient');
    expect(req.user?.isApproved).toBe(true);
  });

  it('accepts a raw token without the Bearer prefix', () => {
    const token = generateToken('user-2', 'doctor', true);
    const req = { headers: { authorization: token } } as AuthRequest;
    const res = mockRes();
    const next = vi.fn() as unknown as NextFunction;

    authMiddleware(req, res, next);
    expect(next).toHaveBeenCalledOnce();
    expect(req.user?.role).toBe('doctor');
  });

  it('rejects a request with no token (401)', () => {
    const req = { headers: {} } as AuthRequest;
    const res = mockRes();
    const next = vi.fn() as unknown as NextFunction;

    authMiddleware(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(401);
    expect(res.body.message).toBe('Authentication required');
  });

  it('rejects an invalid token (401)', () => {
    const req = { headers: { authorization: 'Bearer not-a-real-token' } } as AuthRequest;
    const res = mockRes();
    const next = vi.fn() as unknown as NextFunction;

    authMiddleware(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(401);
    expect(res.body.message).toBe('Invalid or expired token');
  });
});

describe('roleMiddleware', () => {
  let next: NextFunction;
  beforeEach(() => {
    next = vi.fn() as unknown as NextFunction;
  });

  it('returns 401 when no user is attached', () => {
    const req = {} as AuthRequest;
    const res = mockRes();
    roleMiddleware('doctor')(req, res, next);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 403 for an unapproved non-admin user', () => {
    const req = { user: { userId: 'u', role: 'doctor', isApproved: false } } as AuthRequest;
    const res = mockRes();
    roleMiddleware('doctor')(req, res, next);
    expect(res.statusCode).toBe(403);
    expect(res.body.message).toBe('Account pending approval');
  });

  it('returns 403 when the role is not allowed', () => {
    const req = { user: { userId: 'u', role: 'patient', isApproved: true } } as AuthRequest;
    const res = mockRes();
    roleMiddleware('doctor')(req, res, next);
    expect(res.statusCode).toBe(403);
    expect(res.body.message).toBe('Access denied');
  });

  it('calls next for an allowed, approved role', () => {
    const req = { user: { userId: 'u', role: 'doctor', isApproved: true } } as AuthRequest;
    const res = mockRes();
    roleMiddleware('doctor', 'admin')(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });

  it('allows admins even when not approved', () => {
    const req = { user: { userId: 'a', role: 'admin', isApproved: false } } as AuthRequest;
    const res = mockRes();
    roleMiddleware('admin')(req, res, next);
    expect(next).toHaveBeenCalledOnce();
  });
});

describe('approvalMiddleware', () => {
  let next: NextFunction;
  beforeEach(() => {
    next = vi.fn() as unknown as NextFunction;
  });

  it('returns 401 without a user', () => {
    const res = mockRes();
    approvalMiddleware({} as AuthRequest, res, next);
    expect(res.statusCode).toBe(401);
  });

  it('allows admins regardless of approval', () => {
    const req = { user: { userId: 'a', role: 'admin', isApproved: false } } as AuthRequest;
    approvalMiddleware(req, mockRes(), next);
    expect(next).toHaveBeenCalledOnce();
  });

  it('allows skip-auth users through the onboarding bypass', () => {
    const req = { user: { userId: 'skip-auth-123', role: 'patient', isApproved: false } } as AuthRequest;
    approvalMiddleware(req, mockRes(), next);
    expect(next).toHaveBeenCalledOnce();
  });

  it('denies unapproved regular users (403)', () => {
    const req = { user: { userId: 'u', role: 'patient', isApproved: false } } as AuthRequest;
    const res = mockRes();
    approvalMiddleware(req, res, next);
    expect(res.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('allows approved regular users', () => {
    const req = { user: { userId: 'u', role: 'patient', isApproved: true } } as AuthRequest;
    approvalMiddleware(req, mockRes(), next);
    expect(next).toHaveBeenCalledOnce();
  });
});

describe('optionalAuthMiddleware', () => {
  it('populates a temporary skip-auth user when no token is present', () => {
    const req = { headers: {} } as AuthRequest;
    const next = vi.fn() as unknown as NextFunction;
    optionalAuthMiddleware(req, mockRes(), next);
    expect(next).toHaveBeenCalledOnce();
    expect(req.user?.userId.startsWith('skip-auth')).toBe(true);
    expect(req.user?.role).toBe('patient');
  });

  it('decodes a valid token when provided', () => {
    const token = generateToken('real-user', 'doctor', true);
    const req = { headers: { authorization: `Bearer ${token}` } } as AuthRequest;
    const next = vi.fn() as unknown as NextFunction;
    optionalAuthMiddleware(req, mockRes(), next);
    expect(req.user?.userId).toBe('real-user');
  });

  it('falls back to a temp user for an invalid token', () => {
    const req = { headers: { authorization: 'Bearer garbage' } } as AuthRequest;
    const next = vi.fn() as unknown as NextFunction;
    optionalAuthMiddleware(req, mockRes(), next);
    expect(next).toHaveBeenCalledOnce();
    expect(req.user?.userId.startsWith('skip-auth')).toBe(true);
  });
});

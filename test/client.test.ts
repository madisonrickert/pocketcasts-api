import { describe, it, expect } from 'vitest';
import {
  PocketCastsError,
  PocketCastsAuthError,
  PocketCastsAPIError,
} from '../src/errors.js';

describe('PocketCastsError', () => {
  it('is an instance of Error', () => {
    const err = new PocketCastsError('test');
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toBe('test');
    expect(err.name).toBe('PocketCastsError');
  });
});

describe('PocketCastsAuthError', () => {
  it('extends PocketCastsError', () => {
    const err = new PocketCastsAuthError('bad creds');
    expect(err).toBeInstanceOf(PocketCastsError);
    expect(err.name).toBe('PocketCastsAuthError');
  });
});

describe('PocketCastsAPIError', () => {
  it('extends PocketCastsError and includes statusCode', () => {
    const err = new PocketCastsAPIError('not found', 404);
    expect(err).toBeInstanceOf(PocketCastsError);
    expect(err.name).toBe('PocketCastsAPIError');
    expect(err.statusCode).toBe(404);
    expect(err.message).toBe('not found');
  });
});

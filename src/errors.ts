export class PocketCastsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PocketCastsError';
  }
}

export class PocketCastsAuthError extends PocketCastsError {
  constructor(message: string) {
    super(message);
    this.name = 'PocketCastsAuthError';
  }
}

export class PocketCastsAPIError extends PocketCastsError {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'PocketCastsAPIError';
    this.statusCode = statusCode;
  }
}

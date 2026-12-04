export class AIError extends Error {
  constructor(code, message, { retryable = false, status = null } = {}) {
    super(message);
    this.name = 'AIError';
    this.code = code; // not_configured | timeout | rate_limited | provider_error | bad_output | auth
    this.retryable = retryable;
    this.status = status;
  }
}

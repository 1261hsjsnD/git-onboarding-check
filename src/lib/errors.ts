export class ScanError extends Error {
  readonly code: string;
  readonly httpStatus: number;
  readonly retryAfterSeconds?: number;

  constructor(code: string, message: string, httpStatus = 400, retryAfterSeconds?: number) {
    super(message);
    this.name = "ScanError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function toPublicError(error: unknown) {
  if (error instanceof ScanError) {
    return {
      code: error.code,
      message: error.message,
      retryAfterSeconds: error.retryAfterSeconds
    };
  }

  return {
    code: "SCAN_FAILED",
    message: "扫描未完成，请稍后重试。"
  };
}

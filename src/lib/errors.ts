export class AppError extends Error {
  constructor(public code: string, message: string, public status = 400) { super(message); }
}
export const err = (code: string, msg: string, status = 400) => new AppError(code, msg, status);

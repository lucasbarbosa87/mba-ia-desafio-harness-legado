// Erro de regra de negócio. A camada HTTP traduz para {"error": code, "message": message}.
export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message)
  }
}

// Único lugar do front que lê import.meta.env (regra G5).
// A subida (npm run up) define VITE_API_URL com a API desta cópia.
export const API_URL: string = import.meta.env.VITE_API_URL || 'http://localhost:4000'

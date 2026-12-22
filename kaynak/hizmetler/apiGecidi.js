import { Router } from 'express';

// Oturum gerektiren yollar ortak API girişine, oturum kullanmayan hesaplar ayrı yönlendiriciye bağlanır.
export const apiGecidi = Router();
export const oturumsuzApi = Router();

// API işleminin hatalarını Express'e iletir.
export function apiIslemi(islem) {
  return (istek, yanit, sonraki) => Promise.resolve().then(() => islem(istek, yanit)).catch(sonraki);
}

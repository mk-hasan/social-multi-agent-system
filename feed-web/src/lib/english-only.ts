/** Reject non-Latin scripts and common romanized Bengali (Banglish). */

const NON_LATIN_SCRIPT =
  /[\u0980-\u09FF\u0900-\u097F\u0600-\u06FF\u4e00-\u9fff\u3040-\u309f\u30a0-\u30ff\uac00-\ud7af]/;

const ROMAN_BENGALI =
  /\b(ami|amar|amake|tumi|tomar|apni|apnar|kemon|achi|achen|ache|korbo|korchi|korte|parbo|bhalo|valo|shundor|dhonnobad|onek|shokale|bikel|bangladesh|bangla|dhaka|gese|geshe|hobe|jodi|tahole|kintu|ebong|tarpor|apnake|bhalo|lagche|lagbe)\b/gi;

export function isEnglishOnly(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (NON_LATIN_SCRIPT.test(trimmed)) return false;
  const hits = trimmed.match(ROMAN_BENGALI);
  return (hits?.length ?? 0) < 2;
}

export const ENGLISH_ONLY_ERROR =
  "Content must be written in English only (no Bengali or other languages).";

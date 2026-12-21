// Tanzil "quran-uthmani" writes «ٱلْءَاخِرَةِ» with a standalone hamza, which breaks the
// joining of the word in the KFGQPC Hafs font. The Madinah mushaf shows «ٱلۡأٓخِرَةِ».
const SUKUN = '[\\u0652\\u06E1]';
export function fixUthmaniDisplay(text: string): string {
  if (!text) return text;
  return text.replace(new RegExp(`ل(${SUKUN})ء\\u064E?ا`, 'g'), 'ل$1أٓ');
}

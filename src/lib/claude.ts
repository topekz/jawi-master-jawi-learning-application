/** Bridge to the claude.ai artifact runtime. Every call resolves to null outside it. */
declare global { interface Window { claude?: { use?: (n: string) => Promise<any>; hot?: { snapshot?: (f: () => unknown) => void; ready?: (f: (d: any) => void) => void } } } }
const memo: Record<string, Promise<any>> = {};
export const use = (n: string): Promise<any> => (memo[n] ??= window.claude?.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null));
export const inClaude = () => !!window.claude?.use;

/** Saves a file. Returns false if this browser or view cannot. */
export async function saveFile(name: string, data: Blob): Promise<boolean> {
  if (inClaude()) {
    const d = await use('downloads'); if (!d) return false;
    try { await d.save({ filename: name, data }); return true; } catch { return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true;
}

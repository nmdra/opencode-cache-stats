export const UNKNOWN_MODEL_KEY = "unknown/unknown";

export function modelKey(providerID: string, modelID: string): string {
  return `${providerID}/${modelID}`;
}

export function parseModelKey(key: string): { providerID: string; modelID: string } {
  const separator = key.indexOf("/");
  if (separator < 0) return { providerID: "unknown", modelID: key };
  return { providerID: key.slice(0, separator), modelID: key.slice(separator + 1) };
}

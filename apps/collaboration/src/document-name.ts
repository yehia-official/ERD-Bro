export function parseProjectDocumentName(documentName: string): string | null {
  const match = /^project:([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.exec(documentName);
  return match?.[1]?.toLowerCase() ?? null;
}
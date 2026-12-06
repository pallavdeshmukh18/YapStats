declare module '*backend/src/validators/ai.schemas.js' {
  export function requestSchema(feature: string): { safeParse(value: unknown): { success: boolean } }
  export function evidenceCatalog(request: unknown): readonly { id: string }[]
}

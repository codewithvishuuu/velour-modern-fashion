// Shared InsForge client for browser/client code. This is the SSR browser
// client: it reads the `insforge_access_token` cookie and refreshes through
// the app's `/api/auth/refresh` route, so sessions survive page refreshes.
// Auth mutations are exposed as server actions in `lib/auth-actions.ts`.

export { insforge, INSFORGE_BASE_URL } from "./insforge/client"

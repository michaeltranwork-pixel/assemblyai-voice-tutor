import { createHandler } from "../voice-api.mjs";

// Vite builds the static UI. Grok Build provides sign-in ahead of this
// server-side function, which is the only hosted entry point for /api/*.
export default createHandler({ hosted: true });

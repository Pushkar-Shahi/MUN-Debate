// Demo mode keeps everything in this browser: sample data, no server, no real accounts.
// It is opt-in (`npm run dev:demo`). Every other build talks only to the server.
export const DEMO_MODE = import.meta.env.VITE_DEMO === 'true';

// Tells the demo store whose saved data to read.
export const CURRENT_USER_ID_KEY = 'mun_debate_current_user_id';

// Fired when the server says the session is no longer valid.
export const SESSION_EXPIRED_EVENT = 'mun-debate:session-expired';

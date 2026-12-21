/** Configuration publique de l'authentification (sans dépendre de la base). */
export const googleEnabled = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

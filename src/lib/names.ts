export const USERNAME = /^[A-Za-z0-9_]{3,24}$/;
// Username accounts sign in through Supabase's email login with this stand-in address; nothing is ever mailed to it.
export const usernameEmail = (name: string) => `${name.toLowerCase()}@users.kittydecks.vercel.app`;
export const isUsernameEmail = (email?: string) => !!email?.endsWith("@users.kittydecks.vercel.app");

import session from 'express-session';
import {randomBytes} from 'node:crypto';
import dotenv from 'dotenv';
dotenv.config();
const sessionStore = new session.MemoryStore();
export const sessionConfig = session({
    secret: process.env.SESSION_SECRET || randomBytes(48).toString('hex'),
    resave: false,
    saveUninitialized: false,
    name: 'connect.sid',
    store: sessionStore,
    cookie: {
        httpOnly: true,
        secure: 'auto',
        sameSite: 'lax',
        maxAge: 24 * 60 * 60 * 1000,
    },
});
export { sessionStore };

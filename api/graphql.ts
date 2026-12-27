import type { Request, Response } from 'express';
import { getApp } from '../src/server/vercel.js';

export default async function handler(req: Request, res: Response) {
  try {
    const app = await getApp();
    req.url = '/graphql';
    return app(req, res);
  } catch (error) {
    console.error(error);
    res.status(503).json({ errors: [{ message: 'Database unavailable.' }] });
  }
}

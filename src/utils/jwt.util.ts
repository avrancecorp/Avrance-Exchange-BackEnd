import jwt, { type SignOptions, type JwtPayload } from 'jsonwebtoken';
import { env } from '../config/index.js';

export interface TokenPayload {
  userId: string;
  email: string;
}

export interface DecodedToken extends JwtPayload, TokenPayload {}

export const generateAccessToken = (payload: TokenPayload): string => {
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  };

  return jwt.sign(payload, env.JWT_SECRET, options);
};

export const verifyAccessToken = (token: string): DecodedToken => {
  return jwt.verify(token, env.JWT_SECRET) as DecodedToken;
};

export const decodeToken = (token: string): DecodedToken | null => {
  try {
    return jwt.decode(token) as DecodedToken;
  } catch {
    return null;
  }
};

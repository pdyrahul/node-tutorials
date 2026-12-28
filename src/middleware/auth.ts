import type { NextFunction, Request, Response } from "express";
import { verifyAccessToken } from "../modules/auth/service.ts";

// Require a valid `Authorization: Bearer <token>` header and attach the user id.
export function requireAuth(
    req: Request,
    res: Response,
    next: NextFunction
): void {
    const match = req.header("authorization")?.trim().match(/^Bearer\s+(.+)$/i);
    const token = match?.[1].trim();

    if (!token) {
        res.status(401).json({
            success: false,
            message: "Unauthorized"
        });
        return;
    }

    try {
        req.userId = verifyAccessToken(token);
        next();
    } catch {
        res.status(401).json({
            success: false,
            message: "Unauthorized"
        });
    }
}

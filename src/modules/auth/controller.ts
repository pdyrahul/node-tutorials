import type { Request, Response } from "express";
import bcrypt from "bcryptjs";
import { toUser, userRepository } from "../users/repository.ts";
import { mailer } from "./email.ts";
import {
    createPasswordResetToken,
    hashResetToken,
    signAccessToken
} from "./service.ts";
import {
    parseForgotPasswordInput,
    parseLoginInput,
    parseRegisterInput,
    parseResetPasswordInput
} from "./validation.ts";

// POST /api/auth/register - create a user with a hashed password.
async function register(req: Request, res: Response): Promise<void> {
    const input = parseRegisterInput(req.body);

    if (!input) {
        res.status(400).json({
            success: false,
            message: "Invalid user data"
        });
        return;
    }

    if (await userRepository.findByEmail(input.email)) {
        res.status(409).json({
            success: false,
            message: "Email already registered"
        });
        return;
    }

    const passwordHash = await bcrypt.hash(input.password, 10);

    try {
        const user = await userRepository.create({
            name: input.name,
            email: input.email,
            passwordHash
        });

        res.status(201).json({
            success: true,
            message: "User registered successfully",
            data: user
        });

        // Background job: do not block the response; log failures only.
        void mailer.sendWelcomeEmail(user).catch((error: unknown) => {
            console.error("Failed to send welcome email", error);
        });
    } catch (error) {
        // Unique email index also catches two concurrent registrations.
        if ((error as { code?: number }).code === 11000) {
            res.status(409).json({
                success: false,
                message: "Email already registered"
            });
            return;
        }

        throw error;
    }
}

// POST /api/auth/login - verify credentials and return a JWT access token.
async function login(req: Request, res: Response): Promise<void> {
    const input = parseLoginInput(req.body);

    if (!input) {
        res.status(400).json({
            success: false,
            message: "Invalid login data"
        });
        return;
    }

    const user = await userRepository.findByEmail(input.email);
    const passwordMatches =
        user && (await bcrypt.compare(input.password, user.passwordHash));

    // Same response for unknown email and wrong password avoids user enumeration.
    if (!user || !passwordMatches) {
        res.status(401).json({
            success: false,
            message: "Invalid email or password"
        });
        return;
    }

    const accessToken = signAccessToken(user.id);
    // Set the httpOnly cookie before sending the JSON response.
    res.cookie("jwt", accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict",
        maxAge: 60 * 60 * 1000
    });
    res.status(200).json({
        success: true,
        message: "Login successful",
        data: {
            token: accessToken,
            user: toUser(user)
        }
    });
}

// POST /api/auth/forgot-password - email a reset link without revealing accounts.
async function forgotPassword(req: Request, res: Response): Promise<void> {
    const input = parseForgotPasswordInput(req.body);

    if (!input) {
        res.status(400).json({
            success: false,
            message: "Invalid email"
        });
        return;
    }

    const user = await userRepository.findByEmail(input.email);

    if (user) {
        const { token, tokenHash, expiresAt } = createPasswordResetToken();
        await userRepository.setResetToken(user.id, tokenHash, expiresAt);

        // Background job: do not block the response; log failures only.
        void mailer
            .sendPasswordResetEmail(user.email, token)
            .catch((error: unknown) => {
                console.error("Failed to send password reset email", error);
            });
    }

    res.status(200).json({
        success: true,
        message: "If the email exists, a reset link has been sent"
    });
}

// POST /api/auth/reset-password - consume a valid token and set a new password.
async function resetPassword(req: Request, res: Response): Promise<void> {
    const input = parseResetPasswordInput(req.body);

    if (!input) {
        res.status(400).json({
            success: false,
            message: "Invalid reset data"
        });
        return;
    }

    const tokenHash = hashResetToken(input.token);
    const user = await userRepository.findByResetToken(tokenHash);

    if (!user) {
        res.status(400).json({
            success: false,
            message: "Invalid or expired reset token"
        });
        return;
    }

    const passwordHash = await bcrypt.hash(input.newPassword, 10);
    const updated = await userRepository.resetPasswordByToken(
        tokenHash,
        passwordHash
    );

    if (!updated) {
        res.status(400).json({
            success: false,
            message: "Invalid or expired reset token"
        });
        return;
    }

    res.status(200).json({
        success: true,
        message: "Password reset successfully"
    });
}

// GET /api/auth/me - return the user attached by the auth middleware.
async function getCurrentUser(req: Request, res: Response): Promise<void> {
    if (req.userId === undefined) {
        res.status(401).json({
            success: false,
            message: "Unauthorized"
        });
        return;
    }

    const user = await userRepository.findById(req.userId);

    if (!user) {
        res.status(401).json({
            success: false,
            message: "Unauthorized"
        });
        return;
    }

    res.status(200).json({
        success: true,
        data: user
    });
}

export const authController = {
    register,
    login,
    forgotPassword,
    resetPassword,
    getCurrentUser
};

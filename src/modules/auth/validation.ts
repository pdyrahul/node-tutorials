// Validation boundary for auth inputs; returns clean typed data or null.
const REGISTER_FIELDS = ["name", "email", "password"] as const;
const LOGIN_FIELDS = ["email", "password"] as const;
const FORGOT_PASSWORD_FIELDS = ["email"] as const;
const RESET_PASSWORD_FIELDS = ["token", "newPassword"] as const;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface RegisterInput {
    name: string;
    email: string;
    password: string;
}

export interface LoginInput {
    email: string;
    password: string;
}

export interface ForgotPasswordInput {
    email: string;
}

export interface ResetPasswordInput {
    token: string;
    newPassword: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyAllowedFields(
    body: Record<string, unknown>,
    allowed: readonly string[]
): boolean {
    return Object.keys(body).every((key) => allowed.includes(key));
}

function normalizeEmail(email: string): string | null {
    const normalized = email.trim().toLowerCase();

    return EMAIL_PATTERN.test(normalized) ? normalized : null;
}

// Register requires name, email and password; unknown fields are rejected.
export function parseRegisterInput(body: unknown): RegisterInput | null {
    if (!isRecord(body) || !hasOnlyAllowedFields(body, REGISTER_FIELDS)) {
        return null;
    }

    const { name, email, password } = body;

    if (
        typeof name !== "string" ||
        !name.trim() ||
        typeof email !== "string" ||
        typeof password !== "string" ||
        password.length < 8
    ) {
        return null;
    }

    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail) {
        return null;
    }

    return {
        name: name.trim(),
        email: normalizedEmail,
        password
    };
}

// Login requires email and password; unknown fields are rejected.
export function parseLoginInput(body: unknown): LoginInput | null {
    if (!isRecord(body) || !hasOnlyAllowedFields(body, LOGIN_FIELDS)) {
        return null;
    }

    const { email, password } = body;

    if (typeof email !== "string" || typeof password !== "string" || !password) {
        return null;
    }

    const normalizedEmail = normalizeEmail(email);

    if (!normalizedEmail) {
        return null;
    }

    return {
        email: normalizedEmail,
        password
    };
}

export function parseForgotPasswordInput(
    body: unknown
): ForgotPasswordInput | null {
    if (!isRecord(body) || !hasOnlyAllowedFields(body, FORGOT_PASSWORD_FIELDS)) {
        return null;
    }

    const { email } = body;

    if (typeof email !== "string") {
        return null;
    }

    const normalizedEmail = normalizeEmail(email);

    return normalizedEmail ? { email: normalizedEmail } : null;
}

export function parseResetPasswordInput(
    body: unknown
): ResetPasswordInput | null {
    if (!isRecord(body) || !hasOnlyAllowedFields(body, RESET_PASSWORD_FIELDS)) {
        return null;
    }

    const { token, newPassword } = body;

    if (
        typeof token !== "string" ||
        !token.trim() ||
        typeof newPassword !== "string" ||
        newPassword.length < 8
    ) {
        return null;
    }

    return {
        token: token.trim(),
        newPassword
    };
}

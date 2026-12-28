import nodemailer, { type Transporter } from "nodemailer";
import type { User } from "../users/types.ts";

interface MailContext {
    transporter: Transporter;
    from: string;
}

let mailContextPromise: Promise<MailContext> | undefined;

async function createMailContext(): Promise<MailContext> {
    const host = process.env.SMTP_HOST;

    if (host) {
        const port = Number(process.env.SMTP_PORT ?? "587");
        const user = process.env.SMTP_USER;
        // App passwords are often pasted with spaces; SMTP servers expect none.
        const pass = process.env.SMTP_PASS?.replace(/\s+/g, "");

        return {
            transporter: nodemailer.createTransport({
                host,
                port,
                secure: port === 465,
                auth: user && pass ? { user, pass } : undefined
            }),
            // Gmail requires the sender to match the authenticated account.
            from:
                process.env.MAIL_FROM ||
                user ||
                "Task API <no-reply@example.com>"
        };
    }

    if (process.env.NODE_ENV === "production") {
        throw new Error("SMTP_HOST is not configured");
    }

    const account = await nodemailer.createTestAccount();

    return {
        transporter: nodemailer.createTransport({
            host: account.smtp.host,
            port: account.smtp.port,
            secure: account.smtp.secure,
            auth: { user: account.user, pass: account.pass }
        }),
        from: process.env.MAIL_FROM ?? account.user
    };
}

function getMailContext(): Promise<MailContext> {
    if (!mailContextPromise) {
        mailContextPromise = createMailContext().catch((error: unknown) => {
            // Allow a later request to retry after a temporary setup failure.
            mailContextPromise = undefined;
            throw error;
        });
    }

    return mailContextPromise;
}

function getClientUrl(): string {
    return (process.env.CLIENT_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

async function sendMail(options: {
    to: string;
    subject: string;
    text: string;
    html: string;
}): Promise<void> {
    const { transporter, from } = await getMailContext();
    const info = await transporter.sendMail({ from, ...options });
    const previewUrl = nodemailer.getTestMessageUrl(info);

    if (previewUrl) {
        console.log(`Email preview: ${previewUrl}`);
    }
}

async function sendWelcomeEmail(user: User): Promise<void> {
    const loginUrl = `${getClientUrl()}/login`;

    await sendMail({
        to: user.email,
        subject: "Welcome to Task Management API",
        text: `Hi ${user.name},\n\nWelcome! Your account has been created.\n\nLogin here: ${loginUrl}`,
        html: `<p>Hi ${escapeHtml(user.name)},</p><p>Welcome! Your account has been created.</p><p><a href="${escapeHtml(loginUrl)}">Login here</a></p>`
    });
}

async function sendPasswordResetEmail(
    email: string,
    token: string
): Promise<void> {
    const resetUrl = `${getClientUrl()}/reset-password?token=${encodeURIComponent(token)}`;
    const safeResetUrl = escapeHtml(resetUrl);

    await sendMail({
        to: email,
        subject: "Reset your Task Management API password",
        text: `We received a request to reset your password.\n\nReset your password within 15 minutes: ${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
        html: `<p>We received a request to reset your password.</p><p><a href="${safeResetUrl}">Reset your password</a></p><p>This link expires in 15 minutes. If you did not request this, you can ignore this email.</p><p>Or copy this link: ${safeResetUrl}</p>`
    });
}

export const mailer = {
    sendWelcomeEmail,
    sendPasswordResetEmail
};

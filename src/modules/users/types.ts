// Public user shape returned by the API. Password data is never included.
export interface User {
    id: number;
    name: string;
    email: string;
}

// Internal user shape stored in MongoDB, including the hashed password.
export interface UserRecord extends User {
    passwordHash: string;
    resetTokenHash?: string;
    resetTokenExpiresAt?: Date;
}

// Repository input: the caller hashes the password before saving.
export interface CreateUserInput {
    name: string;
    email: string;
    passwordHash: string;
}

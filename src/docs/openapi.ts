// Manual OpenAPI 3 document describing the public API contract.
// Served as JSON at /openapi.json and rendered by Swagger UI at /docs (see src/app.ts).
// Update this file whenever routes, request bodies, or response shapes change.
export const openApiSpec = {
    openapi: "3.0.3",
    info: {
        title: "Task Management API",
        version: "1.0.0",
        description: "REST API for managing tasks."
    },
    servers: [{ url: "/" }],
    tags: [
        { name: "Health" },
        { name: "Auth" },
        { name: "Tasks" }
    ],
    // Every endpoint exposed by the server, grouped by URL path.
    paths: {
        "/": {
            get: {
                tags: ["Health"],
                summary: "Check whether the API is running",
                responses: {
                    "200": {
                        description: "API is running",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/HealthResponse" }
                            }
                        }
                    }
                }
            }
        },
        "/api/auth/register": {
            post: {
                tags: ["Auth"],
                summary: "Register a new user",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: { $ref: "#/components/schemas/RegisterInput" }
                        }
                    }
                },
                responses: {
                    "201": {
                        description: "User registered",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/RegisterResponse" }
                            }
                        }
                    },
                    "400": {
                        description: "Invalid user data or JSON body",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "409": {
                        description: "Email already registered",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "429": {
                        description: "Too many requests (per-IP rate limit)",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "500": {
                        description: "Internal server error",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    }
                }
            }
        },
        "/api/auth/login": {
            post: {
                tags: ["Auth"],
                summary: "Log in and receive a JWT access token",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: { $ref: "#/components/schemas/LoginInput" }
                        }
                    }
                },
                responses: {
                    "200": {
                        description: "Login successful; sets the httpOnly refreshToken cookie",
                        headers: {
                            "Set-Cookie": {
                                description: "httpOnly refresh token cookie scoped to /api/auth",
                                schema: { type: "string" }
                            }
                        },
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/LoginResponse" }
                            }
                        }
                    },
                    "400": {
                        description: "Invalid login data or JSON body",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "401": {
                        description: "Invalid email or password",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "429": {
                        description: "Too many requests (per-IP rate limit)",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "500": {
                        description: "Internal server error",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    }
                }
            }
        },
        "/api/auth/refresh": {
            post: {
                tags: ["Auth"],
                summary: "Rotate the refresh token and issue a new access token",
                security: [{ cookieAuth: [] }],
                responses: {
                    "200": {
                        description: "New access token issued; refresh cookie rotated",
                        headers: {
                            "Set-Cookie": {
                                description: "Rotated httpOnly refresh token cookie",
                                schema: { type: "string" }
                            }
                        },
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/RefreshResponse" }
                            }
                        }
                    },
                    "401": {
                        description: "Missing, invalid, expired, or reused refresh token",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "429": {
                        description: "Too many requests (per-IP rate limit)",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "500": {
                        description: "Internal server error",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    }
                }
            }
        },
        "/api/auth/logout": {
            post: {
                tags: ["Auth"],
                summary: "Revoke the current refresh token and clear the cookie",
                security: [{ cookieAuth: [] }],
                responses: {
                    "200": {
                        description: "Logged out; refresh cookie cleared",
                        headers: {
                            "Set-Cookie": {
                                description: "Expired refresh token cookie",
                                schema: { type: "string" }
                            }
                        },
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/MessageResponse" }
                            }
                        }
                    },
                    "429": {
                        description: "Too many requests (per-IP rate limit)",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "500": {
                        description: "Internal server error",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    }
                }
            }
        },
        "/api/auth/forgot-password": {
            post: {
                tags: ["Auth"],
                summary: "Request a password reset email",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: { $ref: "#/components/schemas/ForgotPasswordInput" }
                        }
                    }
                },
                responses: {
                    "200": {
                        description: "Reset link sent if the email exists",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/MessageResponse" }
                            }
                        }
                    },
                    "400": {
                        description: "Invalid email or JSON body",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "429": {
                        description: "Too many requests (per-IP rate limit)",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "500": {
                        description: "Internal server error",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    }
                }
            }
        },
        "/api/auth/reset-password": {
            post: {
                tags: ["Auth"],
                summary: "Reset a password with a reset token",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: { $ref: "#/components/schemas/ResetPasswordInput" }
                        }
                    }
                },
                responses: {
                    "200": {
                        description: "Password reset successfully",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/MessageResponse" }
                            }
                        }
                    },
                    "400": {
                        description: "Invalid reset data, token, or expired token",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "429": {
                        description: "Too many requests (per-IP rate limit)",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "500": {
                        description: "Internal server error",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    }
                }
            }
        },
        "/api/auth/me": {
            get: {
                tags: ["Auth"],
                summary: "Get the authenticated user",
                security: [{ bearerAuth: [] }],
                responses: {
                    "200": {
                        description: "Current user returned",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/UserResponse" }
                            }
                        }
                    },
                    "401": {
                        description: "Missing, invalid, or expired token",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "500": {
                        description: "Internal server error",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    }
                }
            }
        },
        "/api/tasks": {
            get: {
                tags: ["Tasks"],
                security: [{ bearerAuth: [] }],
                summary: "List, search, filter, and sort tasks with pagination",
                description:
                    "Returns the current user's tasks. Defaults: page=1, limit=20, sort=id, order=asc. Unknown or invalid query parameters return 400.",
                parameters: [
                    {
                        name: "page",
                        in: "query",
                        required: false,
                        description: "Page number to return (default 1)",
                        schema: { type: "integer", minimum: 1, default: 1 }
                    },
                    {
                        name: "limit",
                        in: "query",
                        required: false,
                        description: "Tasks per page (default 20, maximum 100)",
                        schema: {
                            type: "integer",
                            minimum: 1,
                            maximum: 100,
                            default: 20
                        }
                    },
                    {
                        name: "search",
                        in: "query",
                        required: false,
                        description:
                            "Case-insensitive literal substring matched against title or description (max 100 chars; empty is ignored)",
                        schema: { type: "string", maxLength: 100 }
                    },
                    {
                        name: "completed",
                        in: "query",
                        required: false,
                        description: "Filter by completion status",
                        schema: { type: "boolean" }
                    },
                    {
                        name: "sort",
                        in: "query",
                        required: false,
                        description: "Field to sort by (default id)",
                        schema: {
                            type: "string",
                            enum: ["id", "title", "completed"],
                            default: "id"
                        }
                    },
                    {
                        name: "order",
                        in: "query",
                        required: false,
                        description: "Sort direction (default asc)",
                        schema: {
                            type: "string",
                            enum: ["asc", "desc"],
                            default: "asc"
                        }
                    }
                ],
                responses: {
                    "200": {
                        description: "Paginated tasks returned",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/TaskListResponse" }
                            }
                        }
                    },
                    "400": {
                        description: "Invalid query parameters",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "401": {
                        description: "Missing or invalid bearer token",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "500": {
                        description: "Internal server error",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    }
                }
            },
            post: {
                tags: ["Tasks"],
                security: [{ bearerAuth: [] }],
                summary: "Create a task",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: { $ref: "#/components/schemas/CreateTaskInput" }
                        }
                    }
                },
                responses: {
                    "201": {
                        description: "Task created",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/TaskActionResponse" }
                            }
                        }
                    },
                    "400": {
                        description: "Invalid task data or JSON body",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "401": {
                        description: "Missing or invalid bearer token",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "500": {
                        description: "Internal server error",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    }
                }
            }
        },
        // The shared {id} path parameter is defined under components.parameters.TaskId.
        "/api/tasks/{id}": {
            parameters: [
                { $ref: "#/components/parameters/TaskId" }
            ],
            get: {
                tags: ["Tasks"],
                security: [{ bearerAuth: [] }],
                summary: "Get a task by ID",
                responses: {
                    "200": {
                        description: "Task returned",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/TaskResponse" }
                            }
                        }
                    },
                    "400": {
                        description: "Invalid task ID",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "401": {
                        description: "Missing or invalid bearer token",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "404": {
                        description: "Task not found",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "500": {
                        description: "Internal server error",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    }
                }
            },
            patch: {
                tags: ["Tasks"],
                security: [{ bearerAuth: [] }],
                summary: "Update a task by ID",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: { $ref: "#/components/schemas/UpdateTaskInput" }
                        }
                    }
                },
                responses: {
                    "200": {
                        description: "Task updated",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/TaskActionResponse" }
                            }
                        }
                    },
                    "400": {
                        description: "Invalid task ID, update data, or JSON body",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "401": {
                        description: "Missing or invalid bearer token",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "404": {
                        description: "Task not found",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "500": {
                        description: "Internal server error",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    }
                }
            },
            delete: {
                tags: ["Tasks"],
                security: [{ bearerAuth: [] }],
                summary: "Delete a task by ID",
                responses: {
                    "200": {
                        description: "Task deleted",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/TaskActionResponse" }
                            }
                        }
                    },
                    "400": {
                        description: "Invalid task ID",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "401": {
                        description: "Missing or invalid bearer token",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "404": {
                        description: "Task not found",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    },
                    "500": {
                        description: "Internal server error",
                        content: {
                            "application/json": {
                                schema: { $ref: "#/components/schemas/ErrorResponse" }
                            }
                        }
                    }
                }
            }
        }
    },
    // Reusable pieces referenced with $ref throughout the paths above.
    components: {
        parameters: {
            TaskId: {
                name: "id",
                in: "path",
                required: true,
                description: "Positive integer task ID",
                schema: { type: "integer", minimum: 1 }
            }
        },
        securitySchemes: {
            bearerAuth: {
                type: "http",
                scheme: "bearer",
                bearerFormat: "JWT"
            },
            cookieAuth: {
                type: "apiKey",
                in: "cookie",
                name: "refreshToken"
            }
        },
        // Request and response body shapes for the API.
        schemas: {
            LoginInput: {
                type: "object",
                additionalProperties: false,
                required: ["email", "password"],
                properties: {
                    email: { type: "string", format: "email" },
                    password: { type: "string", minLength: 1 }
                }
            },
            ForgotPasswordInput: {
                type: "object",
                additionalProperties: false,
                required: ["email"],
                properties: {
                    email: { type: "string", format: "email" }
                }
            },
            ResetPasswordInput: {
                type: "object",
                additionalProperties: false,
                required: ["token", "newPassword"],
                properties: {
                    token: { type: "string", minLength: 1 },
                    newPassword: { type: "string", minLength: 8 }
                }
            },
            // Registration body: password is hashed before storage, never returned.
            RegisterInput: {
                type: "object",
                additionalProperties: false,
                required: ["name", "email", "password"],
                properties: {
                    name: { type: "string", minLength: 1, pattern: "\\S" },
                    email: { type: "string", format: "email" },
                    password: { type: "string", minLength: 8 }
                }
            },
            // Public user shape returned by auth endpoints.
            User: {
                type: "object",
                additionalProperties: false,
                required: ["id", "name", "email"],
                properties: {
                    id: { type: "integer", minimum: 1 },
                    name: { type: "string", minLength: 1 },
                    email: { type: "string", format: "email" }
                }
            },
            LoginData: {
                type: "object",
                additionalProperties: false,
                required: ["token", "user"],
                properties: {
                    token: {
                        type: "string",
                        description: "Short-lived JWT access token"
                    },
                    user: { $ref: "#/components/schemas/User" }
                }
            },
            RefreshData: {
                type: "object",
                additionalProperties: false,
                required: ["token"],
                properties: {
                    token: {
                        type: "string",
                        description: "New short-lived JWT access token"
                    }
                }
            },
            // Public task shape returned by GET, POST, PATCH and DELETE.
            Task: {
                type: "object",
                additionalProperties: false,
                required: ["id", "title", "description", "completed"],
                properties: {
                    id: { type: "integer", minimum: 1 },
                    title: { type: "string", minLength: 1 },
                    description: { type: "string" },
                    completed: { type: "boolean" }
                }
            },
            // POST body: all fields required; pattern "\\S" rejects whitespace-only titles.
            CreateTaskInput: {
                type: "object",
                additionalProperties: false,
                required: ["title", "description", "completed"],
                properties: {
                    title: { type: "string", minLength: 1, pattern: "\\S" },
                    description: { type: "string" },
                    completed: { type: "boolean" }
                }
            },
            // PATCH body: any non-empty subset of editable fields.
            UpdateTaskInput: {
                type: "object",
                additionalProperties: false,
                minProperties: 1,
                properties: {
                    title: { type: "string", minLength: 1, pattern: "\\S" },
                    description: { type: "string" },
                    completed: { type: "boolean" }
                }
            },
            HealthResponse: {
                type: "object",
                additionalProperties: false,
                required: ["success", "message"],
                properties: {
                    success: { type: "boolean", enum: [true] },
                    message: { type: "string" }
                }
            },
            MessageResponse: {
                type: "object",
                additionalProperties: false,
                required: ["success", "message"],
                properties: {
                    success: { type: "boolean", enum: [true] },
                    message: { type: "string" }
                }
            },
            // Shape used for every error response.
            ErrorResponse: {
                type: "object",
                additionalProperties: false,
                required: ["success", "message"],
                properties: {
                    success: { type: "boolean", enum: [false] },
                    message: { type: "string" }
                }
            },
            RegisterResponse: {
                type: "object",
                additionalProperties: false,
                required: ["success", "message", "data"],
                properties: {
                    success: { type: "boolean", enum: [true] },
                    message: { type: "string" },
                    data: { $ref: "#/components/schemas/User" }
                }
            },
            LoginResponse: {
                type: "object",
                additionalProperties: false,
                required: ["success", "message", "data"],
                properties: {
                    success: { type: "boolean", enum: [true] },
                    message: { type: "string" },
                    data: { $ref: "#/components/schemas/LoginData" }
                }
            },
            RefreshResponse: {
                type: "object",
                additionalProperties: false,
                required: ["success", "message", "data"],
                properties: {
                    success: { type: "boolean", enum: [true] },
                    message: { type: "string" },
                    data: { $ref: "#/components/schemas/RefreshData" }
                }
            },
            UserResponse: {
                type: "object",
                additionalProperties: false,
                required: ["success", "data"],
                properties: {
                    success: { type: "boolean", enum: [true] },
                    data: { $ref: "#/components/schemas/User" }
                }
            },
            TaskResponse: {
                type: "object",
                additionalProperties: false,
                required: ["success", "data"],
                properties: {
                    success: { type: "boolean", enum: [true] },
                    data: { $ref: "#/components/schemas/Task" }
                }
            },
            Pagination: {
                type: "object",
                additionalProperties: false,
                required: ["page", "limit", "total", "totalPages"],
                properties: {
                    page: { type: "integer", minimum: 1 },
                    limit: { type: "integer", minimum: 1, maximum: 100 },
                    total: { type: "integer", minimum: 0 },
                    totalPages: { type: "integer", minimum: 0 }
                }
            },
            TaskListResponse: {
                type: "object",
                additionalProperties: false,
                required: ["success", "data", "pagination"],
                properties: {
                    success: { type: "boolean", enum: [true] },
                    data: {
                        type: "array",
                        items: { $ref: "#/components/schemas/Task" }
                    },
                    pagination: { $ref: "#/components/schemas/Pagination" }
                }
            },
            TaskActionResponse: {
                type: "object",
                additionalProperties: false,
                required: ["success", "message", "data"],
                properties: {
                    success: { type: "boolean", enum: [true] },
                    message: { type: "string" },
                    data: { $ref: "#/components/schemas/Task" }
                }
            }
        }
    }
};

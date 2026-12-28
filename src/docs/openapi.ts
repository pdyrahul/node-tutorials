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
        "/api/tasks": {
            get: {
                tags: ["Tasks"],
                summary: "List tasks with pagination",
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
                        description: "Invalid pagination parameters",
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
        // Request and response body shapes for the task API.
        schemas: {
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
            // Shape used for every 400, 404 and 500 error response.
            ErrorResponse: {
                type: "object",
                additionalProperties: false,
                required: ["success", "message"],
                properties: {
                    success: { type: "boolean", enum: [false] },
                    message: { type: "string" }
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

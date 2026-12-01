// =============================================
// CHATTER - FINAL SERVER.JS
// =============================================

require("dotenv").config();

const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const crypto = require("crypto");

const db = require("./db");

const app = express();
const PORT = process.env.PORT || 3000;

// =============================================
// MIDDLEWARE
// =============================================

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Frontend files are OUTSIDE the backend folder.
const frontendPath = path.join(__dirname, "..");

// =============================================
// PROFILE PICTURE UPLOAD CONFIGURATION
// =============================================

const profileUploadPath = path.join(
    frontendPath,
    "uploads",
    "profile_pictures"
);

fs.mkdirSync(profileUploadPath, { recursive: true });

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, profileUploadPath);
    },

    filename: (req, file, cb) => {
        const extension = path.extname(file.originalname).toLowerCase();
        cb(null, crypto.randomUUID() + extension);
    }
});

const uploadProfilePicture = multer({
    storage,

    limits: {
        fileSize: 5 * 1024 * 1024
    },

    fileFilter: (req, file, cb) => {
        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.mimetype)) {
            return cb(
                new Error("Only JPG, PNG, and WEBP images are allowed.")
            );
        }

        cb(null, true);
    }
});

// Make frontend files and uploaded pictures accessible.
app.use(express.static(frontendPath));

// =============================================
// DATABASE PROMISE HELPER
// =============================================

function query(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.query(sql, params, (err, results) => {
            if (err) {
                reject(err);
            } else {
                resolve(results);
            }
        });
    });
}

// =============================================
// HELPER FUNCTIONS
// =============================================

function sendError(res, message, status = 500) {
    return res.status(status).json({
        success: false,
        message
    });
}

async function isConversationMember(conversationId, userId) {
    const rows = await query(
        `SELECT id
         FROM conversation_members
         WHERE conversation_id = ?
         AND user_id = ?`,
        [conversationId, userId]
    );

    return rows.length > 0;
}

async function isAcceptedConversation(conversationId) {
    const rows = await query(
        `SELECT id
         FROM conversations
         WHERE id = ?
         AND status = 'accepted'`,
        [conversationId]
    );

    return rows.length > 0;
}

// =============================================
// HOME - OPEN LOGIN PAGE
// =============================================

app.get("/", (req, res) => {
    const possiblePages = [
        "login.html",
        "login(1).html",
        "index.html"
    ];

    for (const page of possiblePages) {
        const pagePath = path.join(frontendPath, page);

        if (fs.existsSync(pagePath)) {
            return res.sendFile(pagePath);
        }
    }

    res.send("Chatter Backend is Running!");
});

// =============================================
// REGISTER
// =============================================

app.post("/api/register", async (req, res) => {
    try {
        const fullName = String(req.body.fullName || "").trim();
        const email = String(req.body.email || "").trim().toLowerCase();
        const password = String(req.body.password || "");

        if (!fullName || !email || !password) {
            return sendError(res, "Please complete all fields.", 400);
        }

        if (password.length < 6) {
            return sendError(
                res,
                "Password must be at least 6 characters.",
                400
            );
        }

        const existingUser = await query(
            "SELECT id FROM users WHERE email = ?",
            [email]
        );

        if (existingUser.length > 0) {
            return sendError(res, "Email is already registered.", 409);
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const result = await query(
            `INSERT INTO users
             (full_name, email, password_hash)
             VALUES (?, ?, ?)`,
            [fullName, email, hashedPassword]
        );

        res.json({
            success: true,
            message: "Account created successfully!",
            user: {
                id: result.insertId,
                fullName,
                email
            }
        });

    } catch (err) {
        console.error("REGISTER ERROR:", err);
        sendError(res, "Registration failed.");
    }
});

// =============================================
// LOGIN
// =============================================

app.post("/api/login", async (req, res) => {
    try {
        const email = String(req.body.email || "").trim().toLowerCase();
        const password = String(req.body.password || "");

        if (!email || !password) {
            return sendError(
                res,
                "Please enter your email and password.",
                400
            );
        }

        const users = await query(
            `SELECT
                id,
                full_name,
                email,
                password_hash,
                status,
                bio,
                profile_picture
             FROM users
             WHERE email = ?`,
            [email]
        );

        if (users.length === 0) {
            return sendError(res, "Invalid email or password.", 401);
        }

        const user = users[0];

        const passwordMatch = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordMatch) {
            return sendError(res, "Invalid email or password.", 401);
        }

        res.json({
            success: true,
            message: "Login successful!",
            user: {
                id: user.id,
                fullName: user.full_name,
                email: user.email,
                status: user.status,
                bio: user.bio || "",
                profilePicture: user.profile_picture || null
            }
        });

    } catch (err) {
        console.error("LOGIN ERROR:", err);
        sendError(res, "Login failed.");
    }
});

// =============================================
// GET USER PROFILE
// =============================================

app.get("/api/users/:id/profile", async (req, res) => {
    try {
        const userId = Number(req.params.id);

        if (!userId) {
            return sendError(res, "Invalid user.", 400);
        }

        const users = await query(
            `SELECT
                id,
                full_name AS fullName,
                bio,
                profile_picture AS profilePicture,
                status
             FROM users
             WHERE id = ?`,
            [userId]
        );

        if (users.length === 0) {
                        return sendError(res, "User not found.", 404);
        }

        res.json({
            success: true,
            profile: users[0]
        });

    } catch (err) {
        console.error("GET PROFILE ERROR:", err);
        sendError(res, "Unable to load profile.");
    }
});

// =============================================
// UPDATE USER PROFILE
// =============================================

app.put("/api/users/:id/profile", async (req, res) => {
    try {
        const userId = Number(req.params.id);
        const requesterId = Number(req.body.userId);

        const fullName = String(req.body.fullName || "").trim();
        const bio = String(req.body.bio || "").trim();

        if (!userId || requesterId !== userId) {
            return sendError(res, "Unauthorized request.", 403);
        }

        if (!fullName || fullName.length > 100) {
            return sendError(res, "Please enter a valid name.", 400);
        }

        if (bio.length > 500) {
            return sendError(res, "Bio cannot exceed 500 characters.", 400);
        }

        const result = await query(
            `UPDATE users
             SET full_name = ?, bio = ?
             WHERE id = ?`,
            [fullName, bio || null, userId]
        );

        if (result.affectedRows === 0) {
            const exists = await query(
                "SELECT id FROM users WHERE id = ?",
                [userId]
            );

            if (exists.length === 0) {
                return sendError(res, "User not found.", 404);
            }
        }

        const users = await query(
            `SELECT
                id,
                full_name AS fullName,
                email,
                bio,
                profile_picture AS profilePicture,
                status
             FROM users
             WHERE id = ?`,
            [userId]
        );

        res.json({
            success: true,
            message: "Profile updated successfully!",
            user: users[0]
        });

    } catch (err) {
        console.error("UPDATE PROFILE ERROR:", err);
        sendError(res, "Unable to update profile.");
    }
});

// =============================================
// UPLOAD PROFILE PICTURE
// =============================================

app.post("/api/users/:id/profile-picture", (req, res) => {

    const userId = Number(req.params.id);

    if (!userId) {
        return sendError(res, "Invalid user.", 400);
    }

    uploadProfilePicture.single("profilePicture")(
        req,
        res,
        async (uploadError) => {

            if (uploadError) {
                return sendError(
                    res,
                    uploadError.code === "LIMIT_FILE_SIZE"
                        ? "Image must be 5MB or smaller."
                        : uploadError.message,
                    400
                );
            }

            try {
                const requesterId = Number(req.body.userId);

                if (requesterId !== userId) {
                    if (req.file) {
                        fs.unlinkSync(req.file.path);
                    }

                    return sendError(
                        res,
                        "Unauthorized request.",
                        403
                    );
                }

                if (!req.file) {
                    return sendError(
                        res,
                        "Please select an image.",
                        400
                    );
                }

                const users = await query(
                    "SELECT id FROM users WHERE id = ?",
                    [userId]
                );

                if (users.length === 0) {
                    fs.unlinkSync(req.file.path);

                    return sendError(
                        res,
                        "User not found.",
                        404
                    );
                }

                const picturePath =
                    "/uploads/profile_pictures/" + req.file.filename;

                    console.log("UPLOAD SUCCESS");
console.log("Saved file:", req.file.path);
console.log("Filename:", req.file.filename);
console.log("File exists:", fs.existsSync(req.file.path));

                await query(
                    `UPDATE users
                     SET profile_picture = ?
                     WHERE id = ?`,
                    [picturePath, userId]
                );

                res.json({
                    success: true,
                    message: "Profile picture updated!",
                    profilePicture: picturePath
                });

            } catch (err) {
                console.error("PROFILE PICTURE ERROR:", err);

                if (req.file && fs.existsSync(req.file.path)) {
                    fs.unlinkSync(req.file.path);
                }

                sendError(
                    res,
                    "Unable to upload profile picture."
                );
            }
        }
    );
});

// =============================================
// SEARCH USERS
// =============================================

app.get("/api/users/search", async (req, res) => {
    try {
        const search = String(req.query.q || "").trim();
        const userId = Number(req.query.userId);

        if (!userId) {
            return sendError(res, "Invalid user.", 400);
        }

        if (search.length === 0) {
            return res.json({
                success: true,
                users: []
            });
        }

        const users = await query(
            `SELECT
                id,
                full_name AS fullName,
                email,
                bio,
                profile_picture AS profilePicture
             FROM users
             WHERE id != ?
             AND (full_name LIKE ? OR email LIKE ?)
             ORDER BY full_name ASC
             LIMIT 20`,
            [userId, `%${search}%`, `%${search}%`]
        );

        res.json({
            success: true,
            users
        });

    } catch (err) {
        console.error("SEARCH USERS ERROR:", err);
        sendError(res, "Unable to search users.");
    }
});

// =============================================
// CREATE DIRECT CONVERSATION / SEND REQUEST
// =============================================

app.post("/api/conversations/direct", async (req, res) => {
    try {
        const currentUserId = Number(req.body.currentUserId);
        const otherUserId = Number(req.body.otherUserId);

        if (
            !currentUserId ||
            !otherUserId ||
            currentUserId === otherUserId
        ) {
            return sendError(res, "Invalid users.", 400);
        }

        const otherUser = await query(
            "SELECT id FROM users WHERE id = ?",
            [otherUserId]
        );

        if (otherUser.length === 0) {
            return sendError(res, "User not found.", 404);
        }

        const existing = await query(
            `SELECT
                c.id,
                c.status,
                c.requested_by
             FROM conversations c
             INNER JOIN conversation_members cm
                ON cm.conversation_id = c.id
             WHERE c.conversation_type = 'direct'
             AND cm.user_id IN (?, ?)
             GROUP BY c.id, c.status, c.requested_by
             HAVING COUNT(DISTINCT cm.user_id) = 2
             ORDER BY c.id DESC
             LIMIT 1`,
            [currentUserId, otherUserId]
        );

        if (existing.length > 0) {
            const conversation = existing[0];

            let status = "accepted";

            if (conversation.status === "pending") {
                status =
                    Number(conversation.requested_by) === currentUserId
                        ? "sent"
                        : "pending";
            }

            return res.json({
                success: true,
                status,
                conversationId: conversation.id
            });
        }

        const result = await query(
            `INSERT INTO conversations
             (conversation_type, status, requested_by)
             VALUES ('direct', 'pending', ?)`,
            [currentUserId]
        );

        const conversationId = result.insertId;
                await query(
            `INSERT INTO conversation_members
             (conversation_id, user_id)
             VALUES (?, ?), (?, ?)`,
            [
                conversationId,
                currentUserId,
                conversationId,
                otherUserId
            ]
        );

        res.json({
            success: true,
            status: "sent",
            conversationId
        });

    } catch (err) {
        console.error("CREATE CONVERSATION ERROR:", err);
        sendError(res, "Unable to create conversation.");
    }
});

// =============================================
// GET ACCEPTED CONVERSATIONS
// =============================================

app.get("/api/conversations/:userId", async (req, res) => {
    try {
        const userId = Number(req.params.userId);

        if (!userId) {
            return sendError(res, "Invalid user.", 400);
        }


const conversations = await query(
    `SELECT
        c.id AS conversationId,
        u.id AS userId,
        u.full_name AS fullName,
        u.profile_picture AS profilePicture,
        (
            SELECT COUNT(*)
            FROM messages m
            WHERE m.conversation_id = c.id
            AND m.sender_id != ?
            AND m.read_at IS NULL
        ) AS unreadCount
     FROM conversations c
     INNER JOIN conversation_members mine
        ON mine.conversation_id = c.id
     INNER JOIN conversation_members other
        ON other.conversation_id = c.id
     INNER JOIN users u
        ON u.id = other.user_id
     WHERE mine.user_id = ?
     AND other.user_id != ?
     AND c.status = 'accepted'
     ORDER BY c.id DESC`,
    [userId, userId, userId]
);


        res.json({
            success: true,
            conversations
        });

    } catch (err) {
        console.error("GET CONVERSATIONS ERROR:", err);
        sendError(res, "Unable to load conversations.");
    }
});

// =============================================
// GET INCOMING MESSAGE REQUESTS
// =============================================

app.get("/api/requests/:userId", async (req, res) => {
    try {
        const userId = Number(req.params.userId);

        if (!userId) {
            return sendError(res, "Invalid user.", 400);
        }

        const requests = await query(
            `SELECT
                c.id AS conversationId,
                u.full_name AS fullName
             FROM conversations c
             INNER JOIN conversation_members mine
                ON mine.conversation_id = c.id
             INNER JOIN conversation_members other
                ON other.conversation_id = c.id
             INNER JOIN users u
                ON u.id = other.user_id
             WHERE mine.user_id = ?
             AND other.user_id != ?
             AND c.status = 'pending'
             AND c.requested_by != ?
             ORDER BY c.id DESC`,
            [userId, userId, userId]
        );

        res.json({
            success: true,
            requests
        });

    } catch (err) {
        console.error("GET REQUESTS ERROR:", err);
        sendError(res, "Unable to load requests.");
    }
});

// =============================================
// ACCEPT MESSAGE REQUEST
// =============================================

app.post("/api/requests/:conversationId/accept", async (req, res) => {
    try {
        const conversationId = Number(req.params.conversationId);
        const userId = Number(req.body.userId);

        if (!conversationId || !userId) {
            return sendError(res, "Invalid request.", 400);
        }

        const member = await isConversationMember(
            conversationId,
            userId
        );

        if (!member) {
            return sendError(
                res,
                "You are not part of this conversation.",
                403
            );
        }

        const result = await query(
            `UPDATE conversations
             SET status = 'accepted'
             WHERE id = ?
             AND status = 'pending'
             AND requested_by != ?`,
            [conversationId, userId]
        );

        if (result.affectedRows === 0) {
            return sendError(
                res,
                "Request could not be accepted.",
                400
            );
        }

        res.json({
            success: true,
            message: "Request accepted!"
        });

    } catch (err) {
        console.error("ACCEPT REQUEST ERROR:", err);
        sendError(res, "Unable to accept request.");
    }
});

// =============================================
// DECLINE MESSAGE REQUEST
// =============================================

app.post("/api/requests/:conversationId/decline", async (req, res) => {
    try {
        const conversationId = Number(req.params.conversationId);
        const userId = Number(req.body.userId);

        if (!conversationId || !userId) {
            return sendError(res, "Invalid request.", 400);
        }

        const member = await isConversationMember(
            conversationId,
            userId
        );

        if (!member) {
            return sendError(
                res,
                "You are not part of this conversation.",
                403
            );
        }

        const conversation = await query(
            `SELECT id
             FROM conversations
             WHERE id = ?
             AND status = 'pending'
             AND requested_by != ?`,
            [conversationId, userId]
        );

        if (conversation.length === 0) {
            return sendError(
                res,
                "Request could not be declined.",
                400
            );
        }

        await query(
            "DELETE FROM messages WHERE conversation_id = ?",
            [conversationId]
        );

        await query(
            "DELETE FROM conversation_members WHERE conversation_id = ?",
            [conversationId]
        );

        await query(
            "DELETE FROM conversations WHERE id = ?",
            [conversationId]
        );

        res.json({
            success: true,
            message: "Request declined."
        });

    } catch (err) {
        console.error("DECLINE REQUEST ERROR:", err);
        sendError(res, "Unable to decline request.");
    }
});

// =============================================
// GET MESSAGES
// =============================================

app.get("/api/messages/:conversationId", async (req, res) => {
    try {
        const conversationId = Number(req.params.conversationId);
        const userId = Number(req.query.userId);

        if (!conversationId || !userId) {
            return sendError(res, "Invalid request.", 400);
        }

        const member = await isConversationMember(
            conversationId,
            userId
        );

        const accepted = await isAcceptedConversation(
            conversationId
        );

        if (!member || !accepted) {
            return sendError(
                res,
                "You cannot access this conversation.",
                403
            );
        }

        await query(
            `UPDATE messages
             SET read_at = NOW()
             WHERE conversation_id = ?
             AND sender_id != ?
             AND read_at IS NULL`,
            [conversationId, userId]
        );

        const messages = await query(
            `SELECT
                id,
                conversation_id AS conversationId,
                sender_id AS senderId,
                content,
                created_at AS createdAt,
                edited_at AS editedAt,
                deleted_at AS deletedAt,
                read_at AS readAt
             FROM messages
             WHERE conversation_id = ?
             ORDER BY created_at ASC, id ASC`,
            [conversationId]
        );

        res.json({
            success: true,
            messages
        });

    } catch (err) {
        console.error("GET MESSAGES ERROR:", err);
        sendError(res, "Unable to load messages.");
    }
});

// =============================================
// SEND MESSAGE
// =============================================
app.post("/api/messages", async (req, res) => {
    try {
        const conversationId = Number(req.body.conversationId);
        const senderId = Number(req.body.senderId);
        const content = String(req.body.content || "").trim();

        if (!conversationId || !senderId || !content) {
            return sendError(
                res,
                "Message cannot be empty.",
                400
            );
        }

        const member = await isConversationMember(
            conversationId,
            senderId
        );

        const accepted = await isAcceptedConversation(
            conversationId
        );

        if (!member || !accepted) {
            return sendError(
                res,
                "You cannot send a message here.",
                403
            );
        }

        const result = await query(
            `INSERT INTO messages
             (conversation_id, sender_id, content)
             VALUES (?, ?, ?)`,
            [conversationId, senderId, content]
        );

        const messages = await query(
            `SELECT
                id,
                conversation_id AS conversationId,
                sender_id AS senderId,
                content,
                created_at AS createdAt,
                edited_at AS editedAt,
                deleted_at AS deletedAt,
                read_at AS readAt
             FROM messages
             WHERE id = ?`,
            [result.insertId]
        );

        res.json({
            success: true,
            message: "Message sent.",
            messageData: messages[0]
        });

    } catch (err) {
        console.error("SEND MESSAGE ERROR:", err);
        sendError(res, "Unable to send message.");
    }
});

// =============================================
// EDIT MESSAGE
// =============================================

app.patch("/api/messages/:id", async (req, res) => {
    try {
        const messageId = Number(req.params.id);
        const userId = Number(req.body.userId);
        const content = String(req.body.content || "").trim();

        if (!messageId || !userId || !content) {
            return sendError(res, "Invalid message.", 400);
        }

        const result = await query(
            `UPDATE messages
             SET content = ?,
                 edited_at = NOW()
             WHERE id = ?
             AND sender_id = ?
             AND deleted_at IS NULL`,
            [content, messageId, userId]
        );

        if (result.affectedRows === 0) {
            return sendError(
                res,
                "Message could not be edited.",
                404
            );
        }

        res.json({
            success: true,
            message: "Message updated."
        });

    } catch (err) {
        console.error("EDIT MESSAGE ERROR:", err);
        sendError(res, "Unable to edit message.");
    }
});

// =============================================
// DELETE MESSAGE
// =============================================

app.delete("/api/messages/:id", async (req, res) => {
    try {
        const messageId = Number(req.params.id);
        const userId = Number(req.body.userId);

        if (!messageId || !userId) {
            return sendError(res, "Invalid message.", 400);
        }

        const result = await query(
            `UPDATE messages
             SET deleted_at = NOW(),
                 content = 'This message was deleted.'
             WHERE id = ?
             AND sender_id = ?
             AND deleted_at IS NULL`,
            [messageId, userId]
        );

        if (result.affectedRows === 0) {
            return sendError(
                res,
                "Message could not be deleted.",
                404
            );
        }

        res.json({
            success: true,
            message: "Message deleted."
        });

    } catch (err) {
        console.error("DELETE MESSAGE ERROR:", err);
        sendError(res, "Unable to delete message.");
    }
});

// =============================================
// TYPING STATUS
// =============================================

const typingUsers = new Map();

app.post("/api/typing", async (req, res) => {
    try {
        const conversationId = Number(req.body.conversationId);
        const userId = Number(req.body.userId);
        const isTyping = Boolean(req.body.isTyping);

        if (!conversationId || !userId) {
            return sendError(res, "Invalid request.", 400);
        }

        const member = await isConversationMember(
            conversationId,
            userId
        );

        const accepted = await isAcceptedConversation(
            conversationId
        );

        if (!member || !accepted) {
            return sendError(
                res,
                "Invalid conversation.",
                403
            );
        }

        const key = `${conversationId}-${userId}`;

        if (isTyping) {
            typingUsers.set(key, Date.now());
        } else {
            typingUsers.delete(key);
        }

        res.json({
            success: true
        });

    } catch (err) {
        console.error("TYPING ERROR:", err);
        sendError(res, "Unable to update typing status.");
    }
});

// =============================================
// GET TYPING STATUS
// =============================================

app.get("/api/typing/:conversationId", async (req, res) => {
    try {
        const conversationId = Number(req.params.conversationId);
        const userId = Number(req.query.userId);

        if (!conversationId || !userId) {
            return sendError(res, "Invalid request.", 400);
        }

        const member = await isConversationMember(
            conversationId,
            userId
        );

        if (!member) {
            return sendError(
                res,
                "Invalid conversation.",
                403
            );
        }

        let isTyping = false;

        for (const [key, timestamp] of typingUsers.entries()) {
            const [chatId, typingUserId] = key.split("-").map(Number);

            if (Date.now() - timestamp > 5000) {
                typingUsers.delete(key);
                continue;
            }

            if (
                chatId === conversationId &&
                typingUserId !== userId
            ) {
                isTyping = true;
            }
        }

        res.json({
            success: true,
            isTyping
        });

    } catch (err) {
        console.error("GET TYPING ERROR:", err);
        sendError(res, "Unable to get typing status.");
    }
});

// =============================================
// START SERVER
// =============================================
// =============================================
// START SERVER
// =============================================

app.listen(PORT, "0.0.0.0", () => {
    console.log("------------------------------------");
    console.log("CHATTER SERVER IS RUNNING");
    console.log(`Port: ${PORT}`);
    console.log("------------------------------------");
});
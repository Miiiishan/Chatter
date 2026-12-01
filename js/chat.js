// =====================================
// CHATTER - FINAL CHAT.JS
// =====================================

// GET LOGGED-IN USER
const savedUser =
    sessionStorage.getItem("chatterUser") ||
    localStorage.getItem("chatterUser");

window.chatterCurrentUser = savedUser
    ? JSON.parse(savedUser)
    : null;

const currentUser = window.chatterCurrentUser;

if (!currentUser || !currentUser.id) {
    alert("Please log in first.");
    window.location.href = "login.html";
}

const API = "https://chatter-su97.onrender.com/api";

const messages = document.getElementById("messages");
const messageForm = document.getElementById("messageForm");
const messageInput = document.getElementById("messageInput");
const contactsContainer = document.getElementById("contacts");
const searchInput = document.getElementById("searchInput");
const searchResults = document.getElementById("searchResults");

let activeContact = null;
let activeConversationId = null;
document.body.classList.remove("chat-open");
let conversations = [];

let pinnedChats = JSON.parse(
    localStorage.getItem("chatterPinned") || "[]"
);

let chatMoods = JSON.parse(
    localStorage.getItem("chatterMoods") || "{}"
);

let searchTimer;
let typingTimer;
let refreshTimer = null;
let typingCheckTimer = null;
let isRefreshing = false;

let lastContactsSignature = "";
let lastRequestsSignature = "";
let conversationLoadSequence = 0;
let lastMessagesSignature = "";
let lastMessagesConversationId = null;
// Track unread messages to detect newly received messages
let previousUnreadCounts = new Map();
let unreadTrackingInitialized = false;

// =====================================
// API HELPER
// =====================================

async function api(url, options = {}) {
    const response = await fetch(API + url, {
        ...options,
        cache: "no-store",
        headers: {
            "Content-Type": "application/json",
            ...options.headers
        }
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
        throw new Error(data.message || "Request failed.");
    }

    return data;
}


// =====================================
// PROFILE PICTURE HELPERS
// =====================================

function getProfilePictureUrl(path) {
    if (!path) return "";
    if (/^https?:\/\//i.test(path)) return path;
    const apiOrigin = API.replace(/\/api\/?$/, "");
    return new URL(path, apiOrigin + "/").href;
}

function setAvatarElement(element, user, fallbackClass = "") {
    if (!element || !user) return;

    const picture = user.profilePicture || user.profile_picture;
    const name = user.fullName || user.full_name || "U";
    const initial = name.trim().charAt(0).toUpperCase() || "U";

    element.className = element.className || fallbackClass;

    if (picture) {
        const image = document.createElement("img");
        image.src = getProfilePictureUrl(picture);
        image.alt = `${name}'s profile picture`;
        image.style.cssText = "width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block;";
        image.onerror = () => {
            element.replaceChildren(document.createTextNode(initial));
        };
        element.replaceChildren(image);
    } else {
        element.replaceChildren(document.createTextNode(initial));
    }
}

// =====================================
// CHATTER NOTIFICATIONS
// =====================================

function showToast(message, type = "success") {
    let toast = document.getElementById("chatterToast");

    if (!toast) {
        toast = document.createElement("div");
        toast.id = "chatterToast";
        toast.className = "chatter-toast";
        document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.className = `chatter-toast ${type} show`;

    clearTimeout(window.chatterToastTimer);

    window.chatterToastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 3500);
}

// =====================================
// CONTACT DISPLAY
// =====================================

function renderContacts(force = false) {
    const signature = JSON.stringify({
        conversations,
        pinnedChats,
        activeConversationId
    });

    if (!force && signature === lastContactsSignature) {
        return;
    }

    lastContactsSignature = signature;
    contactsContainer.innerHTML = "";

    const sorted = [...conversations].sort((a, b) =>
        Number(pinnedChats.includes(b.fullName)) -
        Number(pinnedChats.includes(a.fullName))
    );

    if (!sorted.length) {
        contactsContainer.innerHTML =
            '<div class="empty-contacts" id="emptyContacts">No conversations yet.</div>';
        return;
    }

    sorted.forEach(contactData => {
        const contact = document.createElement("div");

        contact.className = "contact";
        contact.dataset.name = contactData.fullName;
        contact.dataset.userId = contactData.userId;
        contact.dataset.conversationId = contactData.conversationId;

        if (
            Number(contactData.conversationId) ===
            Number(activeConversationId)
        ) {
            contact.classList.add("active");
        }

        if (pinnedChats.includes(contactData.fullName)) {
            contact.classList.add("pinned");
        }

        const avatar = document.createElement("div");
        avatar.className = "avatar purple";
        setAvatarElement(avatar, contactData, "avatar purple");

        const info = document.createElement("div");
        info.className = "contact-info";

        const heading = document.createElement("h4");
        heading.textContent = contactData.fullName;
        heading.style.display = "flex";
        heading.style.alignItems = "center";
        heading.style.justifyContent = "space-between";
        heading.style.gap = "8px";

        const unreadCount = Number(contactData.unreadCount || 0);

        if (unreadCount > 0) {
            const unreadBadge = document.createElement("span");
            unreadBadge.className = "unread-badge";
            unreadBadge.textContent = unreadCount > 99 ? "99+" : String(unreadCount);
            unreadBadge.setAttribute("aria-label", `${unreadCount} unread messages`);
            unreadBadge.style.cssText = [
                "display:inline-flex",
                "align-items:center",
                "justify-content:center",
                "min-width:20px",
                "height:20px",
                "padding:0 6px",
                "border-radius:999px",
                "background:#e53950",
                "color:#fff",
                "font-size:11px",
                "font-weight:700",
                "line-height:1",
                "flex-shrink:0"
            ].join(";");

            heading.appendChild(unreadBadge);
        }

        const preview = document.createElement("small");
        preview.textContent = "Conversation";

        info.append(heading, preview);

        const pin = document.createElement("button");
        pin.className = "pin-button";
        pin.type = "button";
        pin.textContent = "⌖";

        contact.append(avatar, info, pin);
        contactsContainer.appendChild(contact);
    });
}

// =====================================
// LOAD CONVERSATIONS
// =====================================


async function loadConversations(force = false) {
    const requestSequence = ++conversationLoadSequence;

    const data = await api(
        `/conversations/${currentUser.id}`
    );

    if (requestSequence !== conversationLoadSequence) return;

    const updatedConversations = Array.isArray(data.conversations)
        ? data.conversations
        : [];

    // Detect newly received unread messages.
    updatedConversations.forEach(contact => {
        const conversationId = Number(contact.conversationId);
        const unreadCount = Number(contact.unreadCount || 0);

        const previousCount = previousUnreadCounts.get(conversationId);

        // Do not show popups during the initial page load.
        if (
            unreadTrackingInitialized &&
            previousCount !== undefined &&
            unreadCount > previousCount &&
            conversationId !== Number(activeConversationId)
        ) {
            const newMessages = unreadCount - previousCount;

            showToast(
                `${contact.fullName} sent you ${newMessages === 1
                    ? "a new message"
                    : `${newMessages} new messages`}!`
            );
        }

        previousUnreadCounts.set(conversationId, unreadCount);
    });

    // Remove conversations that no longer exist.
    const existingIds = new Set(
        updatedConversations.map(c => Number(c.conversationId))
    );

    for (const id of previousUnreadCounts.keys()) {
        if (!existingIds.has(id)) {
            previousUnreadCounts.delete(id);
        }
    }

    unreadTrackingInitialized = true;

    conversations = updatedConversations;

    renderContacts(force);

    if (activeConversationId) {
        const exists = conversations.find(
            c => Number(c.conversationId) ===
                 Number(activeConversationId)
        );

        if (!exists) {
            activeContact = null;
            activeConversationId = null;

            lastMessagesSignature = "";
            lastMessagesConversationId = null;

            showEmptyChat();
            renderContacts(true);
        }
    }
}

// =====================================
// LOAD INCOMING REQUESTS
// =====================================

async function loadRequests() {
    const data = await api(`/requests/${currentUser.id}`);

    let container = document.getElementById("incomingRequests");
    let requestButton = document.getElementById("requestsToggle");
    let requestBadge = document.getElementById("requestsBadge");

    if (!container || !requestButton || !requestBadge) {
        const requestsControl = document.createElement("div");
        requestsControl.className = "requests-control";

        requestButton = document.createElement("button");
        requestButton.id = "requestsToggle";
        requestButton.className = "requests-toggle";
        requestButton.type = "button";
        requestButton.setAttribute("aria-label", "Show incoming requests");
        requestButton.setAttribute("aria-expanded", "false");
        requestButton.title = "Incoming requests";
        requestButton.innerHTML = `
            <span class="requests-icon" aria-hidden="true">✉</span>
            <span class="requests-label">Requests</span>
            <span id="requestsBadge" class="requests-badge" hidden>0</span>
        `;

        container = document.createElement("div");
        container.id = "incomingRequests";
        container.className = "incoming-requests";
        container.hidden = true;

        requestsControl.append(requestButton, container);
        contactsContainer.parentElement.insertBefore(
            requestsControl,
            contactsContainer
        );

        requestBadge = requestButton.querySelector("#requestsBadge");

        requestButton.addEventListener("click", () => {
            const isOpen = !container.classList.contains("is-open");
            container.classList.toggle("is-open", isOpen);
            container.hidden = !isOpen;
            requestButton.setAttribute("aria-expanded", String(isOpen));
        });
    }

    const requests = data.requests || [];
    const signature = JSON.stringify(requests);

    requestBadge.textContent = String(requests.length);
    requestBadge.hidden = requests.length === 0;
    requestButton.classList.toggle("has-requests", requests.length > 0);

    if (signature === lastRequestsSignature) {
        return;
    }

    lastRequestsSignature = signature;
    container.innerHTML = "";

    if (!requests.length) {
        const emptyMessage = document.createElement("p");
        emptyMessage.className = "no-requests";
        emptyMessage.textContent = "You don't have any incoming requests.";
        container.appendChild(emptyMessage);
        return;
    }

    const heading = document.createElement("h4");
    heading.textContent = "Message Requests";
    container.appendChild(heading);

    requests.forEach(request => {
        const item = document.createElement("div");
        item.className = "request-item";

        const name = document.createElement("strong");
        name.textContent = request.fullName;

        const accept = document.createElement("button");
        accept.textContent = "Accept";
        accept.type = "button";

        accept.addEventListener("click", async () => {
            try {
                accept.disabled = true;

                await api(
                    `/requests/${request.conversationId}/accept`,
                    {
                        method: "POST",
                        body: JSON.stringify({
                            userId: currentUser.id
                        })
                    }
                );

                lastRequestsSignature = "";
                // Force a fresh contact-list request after the server confirms
                // acceptance, then open the newly accepted conversation.
                await loadConversations(true);
                await loadRequests();

                const acceptedConversation = conversations.find(
                    item => Number(item.conversationId) ===
                            Number(request.conversationId)
                );

                if (acceptedConversation) {
                    await switchConversation(acceptedConversation.fullName);
                    showToast(`${acceptedConversation.fullName} added to your conversations!`);
                } else {
                    // The request is accepted, but the API did not return it.
                    // Refresh again so the UI does not leave a stale list.
                    await loadConversations(true);
                    showToast("Request accepted. Refreshing your conversations...");
                    console.error("Accepted conversation missing from /conversations response:", {
                        conversationId: request.conversationId,
                        userId: currentUser.id,
                        returnedConversations: conversations
                    });
                }

            } catch (error) {
                alert(error.message);
                accept.disabled = false;
            }
        });

        const decline = document.createElement("button");
        decline.textContent = "Decline";
        decline.type = "button";

        decline.addEventListener("click", async () => {
            try {
                decline.disabled = true;

                await api(
                    `/requests/${request.conversationId}/decline`,
                    {
                        method: "POST",
                        body: JSON.stringify({
                            userId: currentUser.id
                        })
                    }
                );

                lastRequestsSignature = "";
                await loadRequests();

            } catch (error) {
                alert(error.message);
                decline.disabled = false;
            }
        });

        item.append(name, accept, decline);
        container.appendChild(item);
    });
}

// =====================================
// SHOW EMPTY CHAT
// =====================================

function showEmptyChat() {
    messages.innerHTML = "";

    const empty = document.createElement("div");
    empty.className = "empty-contacts";
    empty.textContent =
        "Select a person to start a conversation.";

    messages.appendChild(empty);

    document.getElementById("chatName").textContent =
        "Select a conversation";

    const emptyAvatar = document.getElementById("chatAvatar");
    emptyAvatar.replaceChildren(document.createTextNode("?"));

    document.getElementById("chatPresence").textContent =
        "Choose someone to start messaging";

    document.getElementById("moodLabel").textContent =
        "A little space for good conversations";

    const indicator = document.getElementById("typingIndicator");

    if (indicator) {
        indicator.hidden = true;
    }

    clearTimeout(typingTimer);
}

// =====================================
// OPEN CONVERSATION
// =====================================

async function switchConversation(name) {
    const contact = conversations.find(
        c => c.fullName === name
    );

    if (!contact) return;

    // Stop typing status in the previous conversation
    if (activeConversationId) {
        updateTypingStatus(false, activeConversationId);
    }

    activeContact = contact.fullName;
    activeConversationId = contact.conversationId;
    // Open the full-screen conversation view on mobile.
document.body.classList.add("chat-open");

    clearTimeout(typingTimer);

    lastMessagesSignature = "";
    lastMessagesConversationId = null;

    document.getElementById("chatName").textContent =
        contact.fullName;

    setAvatarElement(
        document.getElementById("chatAvatar"),
        contact,
        "avatar blue"
    );

    document.getElementById("chatPresence").textContent =
        "Conversation";

    const indicator = document.getElementById("typingIndicator");

    if (indicator) {
        indicator.hidden = true;
    }

    document.querySelectorAll(".contact").forEach(item => {
        item.classList.toggle(
            "active",
            Number(item.dataset.conversationId) ===
            Number(activeConversationId)
        );
    });

    lastContactsSignature = "";
    renderContacts();

    document.getElementById("moodLabel").textContent =
        chatMoods[activeContact] ||
        "A little space for good conversations";

    await loadMessages(true);

    // GET MESSAGES marks incoming messages as read on the server.
    // Reload the contact list so this conversation's unread badge clears immediately.
    await loadConversations(true);
}

// =====================================
// RENDER MESSAGES
// =====================================

function renderMessages(messageList, conversationId, force = false) {
    const signature = JSON.stringify(messageList);

    if (
        !force &&
        signature === lastMessagesSignature &&
        Number(lastMessagesConversationId) ===
        Number(conversationId)
    ) {
        return;
    }

    const wasAtBottom =
        messages.scrollHeight -
        messages.scrollTop -
        messages.clientHeight < 100;

    lastMessagesSignature = signature;
    lastMessagesConversationId = conversationId;

    messages.innerHTML = "";

    const divider = document.createElement("div");
    divider.className = "date-divider";
    divider.textContent = "MESSAGES";

    messages.appendChild(divider);

    if (!messageList.length) {
        const empty = document.createElement("div");
        empty.className = "empty-contacts";
        empty.textContent = "No messages yet. Say hello!";

        messages.appendChild(empty);
        return;
    }

    messageList.forEach(item => {
        const isMine =
            Number(item.senderId) === Number(currentUser.id);

        const isDeleted = Boolean(item.deletedAt);

        const bubble = document.createElement("div");

        bubble.className =
            "message " + (isMine ? "sent" : "received");

        const text = document.createElement("span");

        text.textContent = isDeleted
            ? "This message was deleted"
            : item.content;

        if (isDeleted) {
            text.style.fontStyle = "italic";
            text.style.opacity = "0.7";
        }

        bubble.appendChild(text);

        if (item.editedAt && !isDeleted) {
            const edited = document.createElement("small");
            edited.textContent = "Edited";
            edited.style.display = "block";
            edited.style.opacity = "0.65";

            bubble.appendChild(edited);
        }

        const time = document.createElement("small");

        time.textContent = item.createdAt
            ? new Date(item.createdAt).toLocaleTimeString(
                [],
                { hour: "2-digit", minute: "2-digit" }
            )
            : "";

        bubble.appendChild(time);

        // EDIT AND DELETE BUTTONS
        // Only your own messages have these options.

        if (isMine && !isDeleted) {
            const actions = document.createElement("div");
            actions.className = "message-actions";

            const editButton = document.createElement("button");
            editButton.type = "button";
            editButton.textContent = "Edit";

            editButton.addEventListener("click", async () => {
                const newContent = prompt(
                    "Edit your message:",
                    item.content
                );

                if (newContent === null) return;

                const cleanContent = newContent.trim();

                if (!cleanContent) {
                    alert("Message cannot be empty.");
                    return;
                }

                if (cleanContent.length > 5000) {
                    alert("Message is too long.");
                    return;
                }

                try {
                    await api(`/messages/${item.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({
                            userId: currentUser.id,
                            content: cleanContent
                        })
                    });

                    lastMessagesSignature = "";
                                        await loadMessages(true);

                } catch (error) {
                    alert(error.message);
                }
            });

            const deleteButton = document.createElement("button");
            deleteButton.type = "button";
            deleteButton.textContent = "Delete";

            deleteButton.addEventListener("click", async () => {
                const confirmed = confirm(
                    "Delete this message for everyone?"
                );

                if (!confirmed) return;

                try {
                    await api(`/messages/${item.id}`, {
                        method: "DELETE",
                        body: JSON.stringify({
                            userId: currentUser.id
                        })
                    });

                    lastMessagesSignature = "";
                    await loadMessages(true);

                } catch (error) {
                    alert(error.message);
                }
            });

            actions.append(editButton, deleteButton);
            bubble.appendChild(actions);
        }

        messages.appendChild(bubble);
    });

    if (force || wasAtBottom) {
        messages.scrollTop = messages.scrollHeight;
    }
}

// =====================================
// LOAD MESSAGES FROM MYSQL
// =====================================

async function loadMessages(force = false) {
    if (!activeConversationId) return;

    const requestedConversationId = activeConversationId;

    try {
        const data = await api(
            `/messages/${requestedConversationId}?userId=${currentUser.id}`
        );

        if (
            Number(activeConversationId) !==
            Number(requestedConversationId)
        ) {
            return;
        }

        renderMessages(
            data.messages || [],
            requestedConversationId,
            force
        );

    } catch (error) {
        console.error("Load messages error:", error);
    }
}

// =====================================
// SEND MESSAGE TO MYSQL
// =====================================

async function sendMessage(content) {
    if (!activeConversationId) {
        alert("Select an accepted conversation first.");
        return;
    }

    const cleanContent = content.trim();

    if (!cleanContent) return;

    const conversationId = activeConversationId;

    try {
        await api("/messages", {
            method: "POST",
            body: JSON.stringify({
                conversationId,
                senderId: currentUser.id,
                content: cleanContent
            })
        });

        messageInput.value = "";

        updateTypingStatus(false, conversationId);

        const indicator = document.getElementById("typingIndicator");

        if (indicator) {
            indicator.hidden = true;
        }

        if (
            Number(activeConversationId) ===
            Number(conversationId)
        ) {
            await loadMessages(true);
        }

    } catch (error) {
        alert(error.message);
    }
}

// =====================================
// MESSAGE FORM
// =====================================

messageForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (!activeConversationId) {
        alert("Choose an accepted conversation first.");
        return;
    }

    await sendMessage(messageInput.value);
});

// =====================================
// CONTACT CLICK EVENTS
// =====================================

contactsContainer.addEventListener("click", event => {
    const contact = event.target.closest(".contact");

    if (!contact) return;

    const name = contact.dataset.name;

    if (event.target.closest(".pin-button")) {
        if (pinnedChats.includes(name)) {
            pinnedChats = pinnedChats.filter(
                item => item !== name
            );
        } else {
            pinnedChats.push(name);
        }

        localStorage.setItem(
            "chatterPinned",
            JSON.stringify(pinnedChats)
        );

        lastContactsSignature = "";
        renderContacts();

        return;
    }

    switchConversation(name);
});

// =====================================
// SEARCH REGISTERED USERS
// =====================================

searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);

    const query = searchInput.value.trim();

    if (!query) {
        searchResults.innerHTML = "";
        searchResults.style.display = "none";
        return;
    }

    searchTimer = setTimeout(() => {
        searchUsers(query);
    }, 350);
});

async function searchUsers(query) {
    searchResults.textContent = "Searching...";
    searchResults.style.display = "block";

    try {
        const data = await api(
            `/users/search?q=${encodeURIComponent(query)}&userId=${currentUser.id}`
        );

        if (searchInput.value.trim() !== query) return;

        searchResults.innerHTML = "";

        if (!data.users.length) {
            searchResults.textContent =
                "No registered users found.";
            return;
        }

        data.users.forEach(user => {
            const result = document.createElement("div");
            result.className = "search-result";

            const info = document.createElement("div");
            info.className = "search-result-info";

            const name = document.createElement("strong");
            name.textContent = user.fullName;

            const email = document.createElement("small");
            email.textContent = user.email;

            info.append(name, email);

            const button = document.createElement("button");
            button.type = "button";
            button.className = "add-user-button";
            button.textContent = "Add";

            button.addEventListener("click", () => {
                addUserToChats(user, button);
            });

            result.append(info, button);
            searchResults.appendChild(result);
        });

    } catch (error) {
        searchResults.textContent = error.message;
    }
}

// =====================================
// ADD USER / SEND REQUEST
// =====================================
async function addUserToChats(user, button) {
    button.disabled = true;
    button.textContent = "Sending...";

    try {
        const data = await api("/conversations/direct", {
            method: "POST",
            body: JSON.stringify({
                currentUserId: currentUser.id,
                otherUserId: user.id
            })
        });

        searchResults.innerHTML = "";
        searchResults.style.display = "none";
        searchInput.value = "";

        if (data.status === "accepted") {
            lastContactsSignature = "";

            await loadConversations();
            await switchConversation(user.fullName);

            showToast("Conversation opened!");

        } else {
            showToast(
                data.status === "pending"
                    ? "Your message request is pending. Waiting for acceptance."
                    : "Message request sent successfully!"
                                );

            lastContactsSignature = "";
            await loadConversations();
        }

    } catch (error) {
        showToast(error.message, "error");

        button.disabled = false;
        button.textContent = "Add";
    }
}
// =====================================
// NEW CHAT BUTTON
// =====================================

document.getElementById("newChat").addEventListener("click", () => {
    searchInput.focus();

    alert(
        "Search for a registered Chatter user to start a conversation."
    );
});

// =====================================
// MOOD BUTTON
// =====================================

document.getElementById("moodButton").addEventListener("click", () => {
    if (!activeContact) {
        alert("Choose a conversation first.");
        return;
    }

    const moods = [
        "Chill lavender ✦",
        "Focus blue ❄",
        "Happy peach ☀",
        "Midnight purple ☾"
    ];

    const current = chatMoods[activeContact] || moods[0];

    const next = (moods.indexOf(current) + 1) % moods.length;

    chatMoods[activeContact] = moods[next];

    localStorage.setItem(
        "chatterMoods",
        JSON.stringify(chatMoods)
    );

    document.getElementById("moodLabel").textContent =
        moods[next];
});

// =====================================
// FIND MESSAGE
// =====================================

document.getElementById("findButton").addEventListener("click", async () => {
    if (!activeConversationId) {
        alert("Choose a conversation first.");
        return;
    }

    const query = prompt("What message are you looking for?");

    if (!query) return;

    try {
        const conversationId = activeConversationId;

        const data = await api(
            `/messages/${conversationId}?userId=${currentUser.id}`
        );

        const results = data.messages.filter(item =>
            item.content.toLowerCase().includes(query.toLowerCase())
        );

        alert(`Found ${results.length} matching message(s).`);

    } catch (error) {
        alert(error.message);
    }
});

// =====================================
// ATTACHMENT PLACEHOLDER
// =====================================

document.getElementById("attachButton").addEventListener("click", () => {
    alert("File attachment is not connected yet.");
});

// =====================================
// REAL-TIME TYPING INDICATOR
// =====================================

async function updateTypingStatus(isTyping, conversationId = activeConversationId) {
    if (!conversationId) return;

    try {
        await api("/typing", {
            method: "POST",
            body: JSON.stringify({
                conversationId,
                userId: currentUser.id,
                isTyping
            })
        });

    } catch (error) {
        console.error("Typing status error:", error);
    }
}

async function checkOtherTyping() {
    const indicator =
        document.getElementById("typingIndicator");

    if (!indicator || !activeConversationId) {
        if (indicator) indicator.hidden = true;
        return;
    }

    const conversationId = activeConversationId;

    try {
        const response = await fetch(
            `${API}/typing/${conversationId}?userId=${currentUser.id}`,
            { cache: "no-store" }
        );

        const data = await response.json();

        if (
            Number(activeConversationId) !==
            Number(conversationId)
        ) {
            return;
        }

        if (data.isTyping) {
            indicator.textContent =
                `${activeContact} is typing...`;

            indicator.hidden = false;
        } else {
            indicator.hidden = true;
        }

    } catch (error) {
        console.error("Typing check error:", error);
    }
}

messageInput.addEventListener("input", () => {
    if (!activeConversationId) return;

    updateTypingStatus(
        Boolean(messageInput.value.trim()),
        activeConversationId
    );

    clearTimeout(typingTimer);

    const conversationId = activeConversationId;

    typingTimer = setTimeout(() => {
        updateTypingStatus(false, conversationId);
    }, 1200);
});

// =====================================
// AUTOMATIC BACKGROUND REFRESH
// =====================================

async function refreshChatter() {
    if (isRefreshing) return;

    isRefreshing = true;

    try {
        await loadRequests();
        await loadConversations();

        if (activeConversationId) {
            await loadMessages();
        }

    } catch (error) {
        console.error("Background refresh error:", error);

    } finally {
        isRefreshing = false;
    }
}

// =====================================
// MOBILE BACK BUTTON
// =====================================

const mobileBackButton = document.getElementById("mobileBackButton");

if (mobileBackButton) {
    mobileBackButton.addEventListener("click", () => {
        document.body.classList.remove("chat-open");
    });
}

// =====================================
// INITIALIZE CHATTER
// =====================================

async function initializeChatter() {
    showEmptyChat();

    try {
        await loadRequests();
        await loadConversations();

        console.log("Chatter initialized successfully!");

    } catch (error) {
        console.error("Initialization error:", error);
        alert("Unable to load Chatter. Check your server.");

    } finally {
        if (refreshTimer) {
            clearInterval(refreshTimer);
        }

        if (typingCheckTimer) {
            clearInterval(typingCheckTimer);
        }

        refreshTimer = setInterval(refreshChatter, 2000);
        typingCheckTimer = setInterval(checkOtherTyping, 1000);
    }
}

initializeChatter();

window.addEventListener("chatter:profile-updated", () => {
    // Refresh local user data used by the chat UI.
    const saved = sessionStorage.getItem("chatterUser") ||
                  localStorage.getItem("chatterUser");
    if (saved) {
        try { window.chatterCurrentUser = JSON.parse(saved); } catch {}
    }
});


// =============================================
// CHATTER - MAIN.JS WITH PROFILE SYSTEM
// =============================================

// =============================================
// USER SESSION
// =============================================

function getCurrentUser() {
    const savedUser =
        sessionStorage.getItem("chatterUser") ||
        localStorage.getItem("chatterUser");

    try {
        return savedUser ? JSON.parse(savedUser) : null;
    } catch {
        return null;
    }
}

function saveCurrentUser(user) {
    sessionStorage.setItem("chatterUser", JSON.stringify(user));
    localStorage.setItem("chatterUser", JSON.stringify(user));

    window.chatterCurrentUser = user;
}

function escapeHTML(value) {
    return String(value || "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function getAvatarHTML(user, className = "") {
    const picture = user.profilePicture || user.profile_picture;

    if (picture) {
        return `<img class="${className}" src="${escapeHTML(picture)}" alt="Profile picture">`;
    }

    const initial = (user.fullName || user.full_name || "U")
        .trim()
        .charAt(0)
        .toUpperCase();

    return `<span class="${className}">${escapeHTML(initial)}</span>`;
}

// =============================================
// THEME
// =============================================

const themeButton = document.getElementById("themeButton");

const themes = ["dark", "light", "midnight"];

let currentTheme = localStorage.getItem("chatterTheme") || "dark";

function applyTheme() {
    document.body.dataset.theme = currentTheme;

    const labels = {
        dark: "Dark",
        light: "Light",
        midnight: "Midnight"
    };

    if (themeButton) {
        themeButton.innerHTML =
            `◐ <span>Appearance · ${labels[currentTheme]}</span>`;
    }

    localStorage.setItem("chatterTheme", currentTheme);
}

if (themeButton) {
    themeButton.addEventListener("click", () => {
        const currentIndex = themes.indexOf(currentTheme);

        currentTheme = themes[
            (currentIndex + 1) % themes.length
        ];

        applyTheme();
    });
}

applyTheme();

// =============================================
// TOAST
// =============================================

function showToast(message) {
    const toast = document.getElementById("toast");

    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    setTimeout(() => {
        toast.classList.remove("show");
    }, 2200);
}

// =============================================
// MODAL
// =============================================

const backdrop = document.getElementById("modalBackdrop");
const modalContent = document.getElementById("modalContent");

function openModal(content) {
    if (!backdrop || !modalContent) return;

    modalContent.innerHTML = content;
    backdrop.hidden = false;
}

function closeModal() {
    if (!backdrop || !modalContent) return;

    backdrop.hidden = true;
    modalContent.innerHTML = "";
}

document.getElementById("modalClose")
    ?.addEventListener("click", closeModal);

backdrop?.addEventListener("click", event => {
    if (event.target === backdrop) closeModal();
});

document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeModal();
});

// =============================================
// UPDATE SIDEBAR PROFILE
// =============================================

function updateSidebarProfile() {
    const user = getCurrentUser();

    if (!user) return;

    const avatar = document.getElementById("currentUserAvatar");
    const name = document.getElementById("currentUserName");

    if (name) {
        name.textContent = user.fullName || user.full_name || "User";
    }

    if (avatar) {
        const picture = user.profilePicture || user.profile_picture;

        if (picture) {
            avatar.innerHTML = `
                <img
                    src="${escapeHTML(picture)}"
                    alt="Profile picture"
                    style="width:100%;height:100%;object-fit:cover;border-radius:inherit;"
                >
            `;
        } else {
            avatar.textContent =
                (user.fullName || user.full_name || "U")
                .trim()
                .charAt(0)
                .toUpperCase();
        }
    }
}

updateSidebarProfile();

// =============================================
// PROFILE API
// =============================================

async function getUserProfile(userId) {
    const response = await fetch(`/api/users/${userId}/profile`);
    const data = await response.json();

    if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load profile.");
    }

    return data.profile;
}

// =============================================
// OPEN OWN PROFILE
// =============================================

async function openMyProfile() {
    const user = getCurrentUser();

    if (!user || !user.id) {
        showToast("Please log in first.");
        return;
    }

    openModal(`
        <div class="profile-modal">
            <h2>My Profile ✦</h2>
            <p>Your Chatter identity.</p>

            <div class="profile-picture-section">
                <div id="profilePreview" class="profile-preview">
                    ${getAvatarHTML(user)}
                </div>

                <label class="primary-button profile-upload-label">
                    Change Profile Picture
                    <input
                        type="file"
                        id="profilePictureInput"
                        accept="image/jpeg,image/png,image/webp"
                        hidden
                    >
                </label>
            </div>

            <div class="profile-form">
                <label>Full Name</label>
                <input
                    type="text"
                    id="profileNameInput"
                    maxlength="100"
                    value="${escapeHTML(user.fullName || "")}"
                    placeholder="Enter your name"
                >

                <label>Email Address</label>
                <input
                    type="email"
                    value="${escapeHTML(user.email || "")}"
                    disabled
                >

                <label>About Me</label>
                <textarea
                    id="profileBioInput"
                    maxlength="500"
                    rows="4"
                    placeholder="Tell people something about yourself..."
                >${escapeHTML(user.bio || "")}</textarea>

                <div class="profile-character-count">
                    <span id="bioCharacterCount">${(user.bio || "").length}</span>/500
                </div>

                <button class="primary-button" id="saveProfileButton">
                    Save Changes
                </button>

                <button class="modal-option" id="logoutButton">
                    Log Out
                </button>
            </div>
        </div>
    `);

    const bioInput = document.getElementById("profileBioInput");
    const characterCount = document.getElementById("bioCharacterCount");

    bioInput?.addEventListener("input", () => {
        characterCount.textContent = bioInput.value.length;
    });

    // Upload profile picture
    document.getElementById("profilePictureInput")
        ?.addEventListener("change", async event => {

        const file = event.target.files[0];

        if (!file) return;

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.type)) {
            showToast("Please choose a JPG, PNG, or WEBP image.");
            event.target.value = "";
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            showToast("Image must be 5MB or smaller.");
            event.target.value = "";
            return;
        }

        const formData = new FormData();

        formData.append("profilePicture", file);
        formData.append("userId", user.id);

        try {
            showToast("Uploading picture...");

            const response = await fetch(
                `/api/users/${user.id}/profile-picture`,
                {
                    method: "POST",
                    body: formData
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.message || "Upload failed.");
            }

            user.profilePicture = data.profilePicture;

            saveCurrentUser(user);
            updateSidebarProfile();

            const preview = document.getElementById("profilePreview");

            if (preview) {
                preview.innerHTML = `
                    <img
                        src="${escapeHTML(data.profilePicture)}?t=${Date.now()}"
                        alt="Profile picture"
                    >
                `;
            }

            showToast("Profile picture updated!");

        } catch (error) {
            console.error("PROFILE PICTURE ERROR:", error);
            showToast(error.message || "Picture upload failed.");
        }
    });

    // Save profile details
    document.getElementById("saveProfileButton")
        ?.addEventListener("click", async () => {

        const fullName =
            document.getElementById("profileNameInput").value.trim();

        const bio =
            document.getElementById("profileBioInput").value.trim();

        if (!fullName) {
            showToast("Please enter your name.");
            return;
        }

        if (fullName.length > 100 || bio.length > 500) {
            showToast("Please check the length of your details.");
            return;
        }

        const saveButton =
            document.getElementById("saveProfileButton");

        saveButton.disabled = true;
        saveButton.textContent = "Saving...";

        try {
            const response = await fetch(
                `/api/users/${user.id}/profile`,
                {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        userId: user.id,
                        fullName,
                        bio
                    })
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.message || "Unable to save profile.");
            }

            saveCurrentUser({
                ...user,
                ...data.user,
                fullName: data.user.fullName,
                profilePicture:
                    data.user.profilePicture || user.profilePicture || null
            });

            updateSidebarProfile();
            closeModal();
            showToast("Profile updated successfully!");

        } catch (error) {
            console.error("SAVE PROFILE ERROR:", error);
            showToast(error.message || "Unable to save profile.");

            saveButton.disabled = false;
            saveButton.textContent = "Save Changes";
        }
    });

    // Logout
    document.getElementById("logoutButton")
        ?.addEventListener("click", () => {

        const confirmed = confirm("Are you sure you want to log out?");

        if (!confirmed) return;

        sessionStorage.removeItem("chatterUser");
        localStorage.removeItem("chatterUser");

        window.location.href = "/login.html";
    });
}

// =============================================
// OPEN OTHER USER'S PROFILE
// =============================================

async function openUserProfile(userId) {
    const currentUser = getCurrentUser();

    if (!currentUser || !userId) return;

    if (Number(currentUser.id) === Number(userId)) {
        openMyProfile();
        return;
    }

    openModal(`
        <div class="profile-modal">
            <p>Loading profile...</p>
        </div>
    `);

    try {
        const profile = await getUserProfile(userId);

        openModal(`
            <div class="profile-modal other-profile">
                <div class="other-profile-picture">
                    ${getAvatarHTML(profile)}
                </div>

                <h2>${escapeHTML(profile.fullName)}</h2>

                <p class="other-profile-bio">
                    ${escapeHTML(profile.bio || "No bio added yet.")}
                </p>

                <p class="other-profile-status">
                    ● ${escapeHTML(profile.status || "Available")}
                </p>

                <button
                    class="primary-button"
                    id="sendProfileRequestButton"
                >
                    Message
                </button>
            </div>
        `);

        document.getElementById("sendProfileRequestButton")
            ?.addEventListener("click", async () => {

            const button =
                document.getElementById("sendProfileRequestButton");

            button.disabled = true;
            button.textContent = "Sending...";

            try {
                const response = await fetch(
                    "/api/conversations/direct",
                    {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            currentUserId: currentUser.id,
                            otherUserId: profile.id
                        })
                    }
                );

                const data = await response.json();

                if (!response.ok || !data.success) {
                    throw new Error(data.message || "Unable to start conversation.");
                }

                closeModal();

                if (data.status === "sent") {
                    showToast("Message request sent!");
                } else if (data.status === "pending") {
                    showToast("You already have a message request.");
                } else {
                    showToast("Conversation already exists.");
                }

                if (typeof window.refreshChatter === "function") {
                    window.refreshChatter();
                }

            } catch (error) {
                console.error("MESSAGE REQUEST ERROR:", error);
                showToast(error.message || "Unable to send request.");

                button.disabled = false;
                button.textContent = "Message";
            }
        });

    } catch (error) {
        console.error("OPEN PROFILE ERROR:", error);

        openModal(`
            <div class="profile-modal">
                <h2>Profile unavailable</h2>
                <p>${escapeHTML(error.message)}</p>
            </div>
        `);
    }
}

// =============================================
// PROFILE CLICK EVENTS
// =============================================

// Click your sidebar profile to open your profile.
document.querySelector(".user-profile")
    ?.addEventListener("click", event => {
        if (event.target.closest("#statusButton")) return;
        openMyProfile();
    });

// Make the sidebar profile look clickable.
const ownProfileCard = document.querySelector(".user-profile");

if (ownProfileCard) {
    ownProfileCard.style.cursor = "pointer";
}

// Click a search result's information area to view its profile.
document.getElementById("searchResults")
    ?.addEventListener("click", event => {

    if (event.target.closest(".add-user-button")) return;

    const result = event.target.closest(".search-result");

    if (!result) return;

    const userId =
        result.dataset.userId ||
        result.dataset.id;

    if (userId) {
        openUserProfile(userId);
    }
});

// =============================================
// CUSTOM STATUS
// =============================================

document.getElementById("statusButton")
    ?.addEventListener("click", event => {

    event.stopPropagation();

    openModal(`
        <h2>Set your status ✦</h2>
        <p>Choose what you're currently doing.</p>

        <button class="modal-option" data-status="Available">🟢 Available</button>
        <button class="modal-option" data-status="Busy">🔴 Busy</button>
        <button class="modal-option" data-status="Studying">📚 Studying</button>
        <button class="modal-option" data-status="Away">🌙 Away</button>
    `);

    document.querySelectorAll("[data-status]").forEach(button => {
        button.addEventListener("click", () => {
            const status = button.dataset.status;

            document.getElementById("userStatus").textContent =
                "● " + status;

            localStorage.setItem("chatterStatus", status);

            closeModal();
            showToast("Status updated!");
        });
    });
});

const savedStatus = localStorage.getItem("chatterStatus");

if (savedStatus) {
    const statusElement = document.getElementById("userStatus");

    if (statusElement) {
        statusElement.textContent = "● " + savedStatus;
    }
}

// =============================================
// CHAT WALLPAPER
// =============================================

document.getElementById("wallpaperButton")
    ?.addEventListener("click", () => {

    openModal(`
        <h2>Wallpaper Studio 🎨</h2>
        <p>Give your conversations a different atmosphere.</p>

        <button class="modal-option" data-wallpaper="none">Classic</button>
        <button class="modal-option" data-wallpaper="stars">Starry Night ✨</button>
        <button class="modal-option" data-wallpaper="gradient">Dreamy Gradient</button>
        <button class="modal-option" data-wallpaper="grid">Minimal Grid</button>
    `);

    document.querySelectorAll("[data-wallpaper]").forEach(button => {
        button.addEventListener("click", () => {
            const wallpaper = button.dataset.wallpaper;

            document.body.dataset.wallpaper = wallpaper;

            localStorage.setItem("chatterWallpaper", wallpaper);

            closeModal();
            showToast("Wallpaper changed!");
        });
    });
});

document.body.dataset.wallpaper =
    localStorage.getItem("chatterWallpaper") || "none";

// =============================================
// PERSONAL SPACE
// =============================================

document.getElementById("notesButton")
    ?.addEventListener("click", openPersonalSpace);

function openPersonalSpace() {
    let notes = [];

    try {
        notes = JSON.parse(
            localStorage.getItem("chatterNotes")
        ) || [];
    } catch {
        notes = [];
    }

    openModal(`
        <h2>Personal Space ✎</h2>
        <p>Your private place for reminders, ideas, and little notes.</p>

        <textarea id="noteInput"
            placeholder="Write something important..."></textarea>

        <button class="primary-button" id="saveNote">
            Save Note
        </button>

        <h3 style="margin-top:22px;font-size:12px">
            YOUR NOTES
        </h3>

        <div id="notesList"></div>
    `);

    function renderNotes() {
        const list = document.getElementById("notesList");

        list.innerHTML = "";

        if (!notes.length) {
            list.textContent = "No notes saved yet.";
            return;
        }

        notes.forEach((note, index) => {
            const item = document.createElement("div");
            item.className = "note-item";

            const text = document.createElement("span");
            text.textContent = note;

            const remove = document.createElement("button");
            remove.textContent = " × ";
            remove.style.cssText =
                "float:right;border:0;background:none;color:#d9a9ff;cursor:pointer";

            remove.addEventListener("click", () => {
                notes.splice(index, 1);

                localStorage.setItem(
                    "chatterNotes",
                    JSON.stringify(notes)
                );

                renderNotes();
            });

            item.append(text, remove);
            list.appendChild(item);
        });
    }

    document.getElementById("saveNote")
        .addEventListener("click", () => {

        const input = document.getElementById("noteInput");
        const value = input.value.trim();

        if (!value) {
            showToast("Write a note first!");
            return;
        }

        notes.unshift(value);

        localStorage.setItem(
            "chatterNotes",
            JSON.stringify(notes)
        );

        input.value = "";
        renderNotes();
        showToast("Note saved!");
    });

    renderNotes();
}

// =============================================
// MORE OPTIONS
// =============================================

document.getElementById("moreButton")
    ?.addEventListener("click", () => {
        showToast("Welcome to your Chatter space ✦");
    });

// =============================================
// MAKE FUNCTIONS AVAILABLE TO OTHER FILES
// =============================================

window.openMyProfile = openMyProfile;
window.openUserProfile = openUserProfile;
window.showToast = showToast;
window.refreshSidebarProfile = updateSidebarProfile;

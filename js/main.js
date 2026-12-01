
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


function getProfilePictureUrl(picture) {
    if (!picture) return "";
    if (/^https?:\/\//i.test(picture) || picture.startsWith("data:")) return picture;
    const cleanPath = picture.startsWith("/") ? picture : `/${picture}`;
    return `https://chatter-su97.onrender.com${cleanPath}`;
}

function getAvatarHTML(user, className = "") {
    const picture = user.profilePicture || user.profile_picture;

    if (picture) {
        return `<img class="${className}" src="${escapeHTML(getProfilePictureUrl(picture))}" alt="Profile picture">`;
    }

    const initial = (user.fullName || user.full_name || "U")
        .trim()
        .charAt(0)
        .toUpperCase();

    return `<span class="${className}">${escapeHTML(initial)}</span>`;
}


// =====================================
// THEME SETTINGS
// =====================================

const themeButton = document.getElementById("themeButton");
const themes = ["light", "dark", "midnight"];

let currentTheme = localStorage.getItem("chatterTheme") || "light";

function applyTheme() {
    document.body.dataset.theme = currentTheme;
    document.documentElement.dataset.theme = currentTheme;

    document.body.classList.toggle("light-theme", currentTheme === "light");
    document.body.classList.toggle("dark-theme", currentTheme === "dark");

    const labels = {
        light: "Light",
        dark: "Dark",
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
        currentTheme = themes[(currentIndex + 1) % themes.length];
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
                    src="${escapeHTML(getProfilePictureUrl(picture))}"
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

window.showToast = showToast;
window.refreshSidebarProfile = updateSidebarProfile;

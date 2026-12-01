// =============================================
// CHATTER - PROFILE.JS
// Profile viewing, editing, and picture uploads
// =============================================

// These shared functions are provided by main.js:
// getCurrentUser, saveCurrentUser, escapeHTML, getAvatarHTML,
// showToast, openModal, closeModal, updateSidebarProfile.

// =============================================
// PROFILE API
// =============================================

const PROFILE_API = "https://chatter-su97.onrender.com/api";

async function getUserProfile(userId) {
    const response = await fetch(`${PROFILE_API}/users/${encodeURIComponent(userId)}/profile`, {
        cache: "no-store"
    });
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

    let selectedPictureFile = null;
    let previewObjectUrl = null;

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
                <small id="pictureSelectionStatus">Choose a picture, then press Save Changes.</small>
            </div>

            <div class="profile-form">
                <label>Full Name</label>
                <input
                    type="text"
                    id="profileNameInput"
                    maxlength="100"
                    value="${escapeHTML(user.fullName || user.full_name || "")}"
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
    const pictureInput = document.getElementById("profilePictureInput");
    const preview = document.getElementById("profilePreview");
    const pictureStatus = document.getElementById("pictureSelectionStatus");
    const saveButton = document.getElementById("saveProfileButton");

    bioInput?.addEventListener("input", () => {
        if (characterCount) characterCount.textContent = bioInput.value.length;
    });

    // Selecting a picture ONLY previews it. No network request happens here.
    pictureInput?.addEventListener("change", event => {
        const file = event.target.files?.[0];
        if (!file) return;

        const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

        if (!allowedTypes.includes(file.type)) {
            showToast("Please choose a JPG, PNG, or WEBP image.");
            event.target.value = "";
            selectedPictureFile = null;
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            showToast("Image must be 5MB or smaller.");
            event.target.value = "";
            selectedPictureFile = null;
            return;
        }

        selectedPictureFile = file;

        if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
        previewObjectUrl = URL.createObjectURL(file);

        preview.innerHTML = `
            <img
                src="${previewObjectUrl}"
                alt="New profile picture preview"
                style="width:100%;height:100%;object-fit:cover;border-radius:inherit;"
            >
        `;

        pictureStatus.textContent = `${file.name} selected. It will upload when you save.`;
    });

    saveButton?.addEventListener("click", async () => {
        const fullName = document.getElementById("profileNameInput").value.trim();
        const bio = document.getElementById("profileBioInput").value.trim();

        if (!fullName) {
            showToast("Please enter your name.");
            return;
        }

        if (fullName.length > 100 || bio.length > 500) {
            showToast("Please check the length of your details.");
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = "Saving...";

        try {
            let updatedUser = { ...user };

            // Upload the selected image only after the user clicks Save.
            if (selectedPictureFile) {
                const formData = new FormData();
                formData.append("profilePicture", selectedPictureFile);
                formData.append("userId", user.id);

                const pictureResponse = await fetch(
                    `${PROFILE_API}/users/${encodeURIComponent(user.id)}/profile-picture`,
                    {
                        method: "POST",
                        body: formData,
                        cache: "no-store"
                    }
                );

                const pictureData = await pictureResponse.json();

                if (!pictureResponse.ok || !pictureData.success) {
                    throw new Error(pictureData.message || "Picture upload failed.");
                }

                updatedUser.profilePicture = pictureData.profilePicture || null;
                updatedUser.profile_picture = pictureData.profilePicture || null;
            }

            // Save the name and bio.
            const response = await fetch(
                `${PROFILE_API}/users/${encodeURIComponent(user.id)}/profile`,
                {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        userId: user.id,
                        fullName,
                        bio
                    }),
                    cache: "no-store"
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.message || "Unable to save profile.");
            }

            updatedUser = {
                ...updatedUser,
                ...data.user,
                id: user.id,
                fullName: data.user.fullName || fullName,
                bio: data.user.bio ?? bio,
                profilePicture:
                    updatedUser.profilePicture ||
                    data.user.profilePicture ||
                    user.profilePicture ||
                    user.profile_picture ||
                    null
            };

            updatedUser.profile_picture = updatedUser.profilePicture;

            saveCurrentUser(updatedUser);
            updateSidebarProfile();

            // Tell the chat script to refresh avatars and contact data.
            window.dispatchEvent(new CustomEvent("chatter:profile-updated", {
                detail: { user: updatedUser }
            }));

            if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
            closeModal();
            showToast("Profile updated successfully!");

        } catch (error) {
            console.error("SAVE PROFILE ERROR:", error);
            showToast(error.message || "Unable to save profile.");
            saveButton.disabled = false;
            saveButton.textContent = "Save Changes";
        }
    });

    document.getElementById("logoutButton")?.addEventListener("click", () => {
        if (!confirm("Are you sure you want to log out?")) return;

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
            <div class="profile-modal">
                <div class="other-profile-picture">
                    ${getAvatarHTML(profile)}
                </div>

                <h2>${escapeHTML(profile.fullName || "User")}</h2>

                <p class="other-profile-bio">
                    ${escapeHTML(profile.bio || "No bio added yet.")}
                </p>

                <p class="other-profile-status">
                    ● ${escapeHTML(profile.status || "Available")}
                </p>

                <button class="primary-button" id="sendProfileRequestButton">
                    Message
                </button>
            </div>
        `);

        document.getElementById("sendProfileRequestButton")
            ?.addEventListener("click", async () => {
                const button = document.getElementById("sendProfileRequestButton");
                button.disabled = true;
                button.textContent = "Sending...";

                try {
                    const response = await fetch(`${PROFILE_API}/conversations/direct`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            currentUserId: currentUser.id,
                            otherUserId: profile.id
                        })
                    });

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

document.querySelector(".user-profile")
    ?.addEventListener("click", event => {
        if (event.target.closest("#statusButton")) return;
        openMyProfile();
    });

const ownProfileCard = document.querySelector(".user-profile");
if (ownProfileCard) ownProfileCard.style.cursor = "pointer";

document.getElementById("searchResults")
    ?.addEventListener("click", event => {
        if (event.target.closest(".add-user-button")) return;

        const result = event.target.closest(".search-result");
        if (!result) return;

        const userId = result.dataset.userId || result.dataset.id;
        if (userId) openUserProfile(userId);
    });

window.openMyProfile = openMyProfile;
window.openUserProfile = openUserProfile;

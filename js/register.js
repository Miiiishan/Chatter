
const registerForm = document.getElementById("registerForm");

const fullName = document.getElementById("fullName");
const email = document.getElementById("registerEmail");
const password = document.getElementById("registerPassword");
const confirmPassword = document.getElementById("confirmPassword");

const errorBox = document.getElementById("registerError");
const successBox = document.getElementById("registerSuccess");
const registerButton = document.getElementById("registerButton");

// Display error
function showError(message) {
    errorBox.querySelector("p").textContent = message;
    errorBox.classList.remove("show");

    void errorBox.offsetWidth;

    errorBox.classList.add("show");
    successBox.classList.remove("show");
}

// Clear messages
function clearMessages() {
    errorBox.classList.remove("show");
    successBox.classList.remove("show");
}

// Password visibility
document.querySelectorAll(".toggle-password").forEach(button => {
    button.addEventListener("click", () => {
        const target = document.getElementById(button.dataset.target);

        const hidden = target.type === "password";

        target.type = hidden ? "text" : "password";
        button.textContent = hidden ? "HIDE" : "SHOW";
    });
});

// Remove errors while typing
[fullName, email, password, confirmPassword].forEach(input => {
    input.addEventListener("input", clearMessages);
});

// Register account
registerForm.addEventListener("submit", async event => {
    event.preventDefault();
    clearMessages();

    const name = fullName.value.trim();
    const userEmail = email.value.trim().toLowerCase();
    const userPassword = password.value;
    const confirmation = confirmPassword.value;

    if (!name || !userEmail || !userPassword || !confirmation) {
        showError("Please complete all fields.");
        return;
    }

    if (userPassword.length < 6) {
        showError("Your password must contain at least 6 characters.");
        return;
    }

    if (userPassword !== confirmation) {
        showError("Your passwords don't match!");
        confirmPassword.value = "";
        confirmPassword.focus();
        return;
    }

    registerButton.disabled = true;
    registerButton.querySelector("span").textContent = "Creating account...";

    try {
        const response = await fetch(
            "https://chatter-su97.onrender.com/api/register",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    fullName: name,
                    email: userEmail,
                    password: userPassword
                })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Registration failed.");
        }

        successBox.querySelector("p").textContent = data.message;
        successBox.classList.add("show");

        registerForm.reset();

        registerButton.querySelector("span").textContent =
            "Account created!";

        setTimeout(() => {
            window.location.href = "login.html";
        }, 1500);

    } catch (error) {
        showError(
            error.message === "Failed to fetch"
                ? "Cannot connect to Chatter server. Please try again."
                : error.message
        );

        registerButton.disabled = false;
        registerButton.querySelector("span").textContent =
            "Create my account";
    }
});

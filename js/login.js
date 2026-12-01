
const loginForm = document.getElementById("loginForm");

const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const rememberMe = document.getElementById("rememberMe");

const errorBox = document.getElementById("errorMessage");
const loginButton = document.getElementById("loginButton");

function showError(message) {
    errorBox.querySelector("p").textContent = message;
    errorBox.classList.remove("show");

    void errorBox.offsetWidth;

    errorBox.classList.add("show");
}

function clearError() {
    errorBox.classList.remove("show");
}

[emailInput, passwordInput].forEach(input => {
    input.addEventListener("input", clearError);
});

// SHOW OR HIDE PASSWORD
document.querySelectorAll(".toggle-password").forEach(button => {
    button.addEventListener("click", () => {

        const target = document.getElementById(button.dataset.target);

        if (!target) return;

        const isHidden = target.type === "password";

        target.type = isHidden ? "text" : "password";

        button.textContent = isHidden ? "HIDE" : "SHOW";

        button.setAttribute("aria-label",
            isHidden ? "Hide password" : "Show password"
        );

        button.setAttribute("aria-pressed", String(isHidden));

        target.focus();
    });
});

// LOGIN
loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    clearError();

    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    if (!email || !password) {
        showError("Please enter your email and password.");
        return;
    }

    loginButton.disabled = true;
    loginButton.querySelector("span").textContent = "Logging in...";

    try {
        const response = await fetch("https://chatter-su97.onrender.com/api/login", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email: email,
                password: password
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Login failed.");
        }

        // Save the logged-in user
        const userData = JSON.stringify(data.user);

        // Clear any previous login
        localStorage.removeItem("chatterUser");
        sessionStorage.removeItem("chatterUser");

        if (rememberMe && rememberMe.checked) {
            localStorage.setItem("chatterUser", userData);
        } else {
            sessionStorage.setItem("chatterUser", userData);
        }

        // Open the main Chatter page
        window.location.href = "index.html";

    } catch (error) {
        showError(
            error.message === "Failed to fetch"
                ? "Cannot connect to Chatter server. Please try again."
                : error.message
        );

        loginButton.disabled = false;
        loginButton.querySelector("span").textContent = "Log In";
    }
});

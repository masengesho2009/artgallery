const form = document.querySelector("#admin-login-form");
const password = document.querySelector("#password");
const toggle = document.querySelector(".show-password");
const message = document.querySelector("#form-message");
const submitButton = form.querySelector('button[type="submit"]');

toggle.addEventListener("click", () => {
  const visible = password.type === "password";
  password.type = visible ? "text" : "password";
  toggle.textContent = visible ? "Hide" : "Show";
  toggle.setAttribute(
    "aria-label",
    visible ? "Hide password" : "Show password",
  );
  toggle.setAttribute("aria-pressed", String(visible));
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (submitButton.disabled) return;
  message.textContent = "";

  if (!form.reportValidity()) return;

  const email = document.querySelector("#email").value.trim();
  const passwordValue = password.value;

  submitButton.disabled = true;
  submitButton.textContent = "Signing in…";

  try {
    const { data, error } = await window.studioSupabase.auth.signInWithPassword(
      {
        email,
        password: passwordValue,
      },
    );

    if (error) throw error;
    if (!data.session) throw new Error("Sign-in did not create a session.");

    // Authentication alone does not confer gallery management access.
    const verified = await window.studioSupabase.auth.getUser();
    if (verified.error || !verified.data?.user)
      throw new Error("Unable to verify account.");
    const membership = await window.studioSupabase.rpc("studio_is_admin");
    if (membership.error || membership.data !== true) {
      await window.studioSupabase.auth.signOut({ scope: "local" });
      throw new Error("This account is not authorized to manage K Art.");
    }
    password.value = "";
    window.location.replace("dashboard.html");
  } catch (error) {
    message.textContent =
      error.message === "Invalid login credentials"
        ? "The email or password is incorrect. Please try again."
        : error.message === "This account is not authorized to manage K Art."
          ? error.message
          : "We could not verify your sign-in. Please check your connection and try again.";
    submitButton.disabled = false;
    submitButton.innerHTML = 'Sign in <span aria-hidden="true">↗</span>';
  }
});

if (window.studioSupabase) {
  submitButton.disabled = false;
  message.textContent = "";
} else {
  message.textContent =
    "Sign-in could not load. Check your connection and reload this page.";
}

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

  let signedIn = false;
  try {
    const { data, error } = await window.studioSupabase.auth.signInWithPassword(
      {
        email,
        password: passwordValue,
      },
    );

    if (error) throw error;
    if (!data.session) throw new Error("Sign-in did not create a session.");

    signedIn = true;
    // Authentication alone does not confer gallery management access.
    const verified = await window.studioSupabase.auth.getUser();
    if (verified.error || !verified.data?.user?.id ||
        verified.data.user.id !== data.session.user?.id)
      throw new Error("Unable to verify account.");
    const membership = await window.studioSupabase.rpc("studio_is_admin");
    if (membership.error) throw membership.error;
    if (membership.data === false) {
      throw new Error("This account is not authorized to manage K Art.");
    }
    if (membership.data !== true) throw new Error("Unable to verify access.");
    password.value = "";
    window.location.replace("dashboard.html");
  } catch (error) {
    if (signedIn) {
      try {
        await window.studioSupabase.auth.signOut({ scope: "local" });
      } catch {
        // Keep the original verification error visible if logout also fails.
      }
    }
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

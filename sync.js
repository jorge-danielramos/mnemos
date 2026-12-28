import { t, bindLabels } from "./language.js";
import { createClient } from "@supabase/supabase-js";
export function setupCloud(el, get, replace) {
  const url =
    localStorage.getItem("project") || import.meta.env.VITE_SUPABASE_URL;
  const key =
    localStorage.getItem("publicKey") || import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) {
    el.innerHTML =
      '<details><summary>Connect a Supabase project</summary><p>Run schema.sql in your project first. Use the same project on each device.</p><input placeholder="https://your-project.supabase.co"><input placeholder="Publishable key"><button>Connect</button></details>';
    const localize = bindLabels(el);
    document.getElementById("language").addEventListener("change", localize);
    el.querySelector("button").onclick = () => {
      const [u, k] = [...el.querySelectorAll("input")].map((i) =>
        i.value.trim(),
      );
      if (
        !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(u) ||
        !k.startsWith("sb_publishable_")
      )
        return alert(t("Enter the project URL and a publishable key."));
      localStorage.setItem("project", u);
      localStorage.setItem("publicKey", k);
      location.reload();
    };
    return;
  }
  const client = createClient(url, key);
  let refreshLabels = () => {};
  document
    .getElementById("language")
    .addEventListener("change", () => refreshLabels());
  function action(label, run) {
    const b = document.createElement("button");
    b.textContent = label;
    el.append(b);
    b.onclick = async () => {
      b.disabled = true;
      try {
        await run();
      } catch (e) {
        alert(e.message);
      } finally {
        b.disabled = false;
      }
    };
  }
  client.auth.onAuthStateChange((event, session) => {
    el.replaceChildren();
    if (!session) {
      el.innerHTML =
        '<input type="email" placeholder="Email"><input type="password" placeholder="Password">';
      for (const method of ["signInWithPassword", "signUp"])
        action(method === "signUp" ? "Register" : "Sign in", async () => {
          const [email, password] = [...el.querySelectorAll("input")].map(
            (i) => i.value,
          );
          const { data, error } = await client.auth[method]({
            email,
            password,
          });
          if (error) throw error;
          if (!data.session)
            alert(t("Check your email to verify your account."));
        });
      action("Disconnect", () => {
        localStorage.removeItem("project");
        localStorage.removeItem("publicKey");
        location.reload();
      });
      refreshLabels = bindLabels(el);
      return;
    }
    const user = session.user;
    el.textContent = user.email + " · ";
    const hint = document.createElement("span");
    hint.textContent = "Manual sync. Pull before editing on another device.";
    el.append(hint);
    el.append(document.createElement("p"));
    const table = () => client.from("maps");
    action("Push map", async () => {
      if (!confirm(t("Replace your cloud copy with this local map?"))) return;
      const { error } = await table().upsert({ owner: user.id, nodes: get() });
      if (error) throw error;
      alert(t("Cloud copy saved."));
    });
    action("Pull map", async () => {
      const { data, error } = await table()
        .select("nodes")
        .eq("owner", user.id)
        .maybeSingle();
      if (error) throw error;
      if (!data) return alert(t("No cloud copy yet."));
      if (confirm(t("Replace local data with your cloud map?")))
        replace(data.nodes);
    });
    action("Sign out", async () => {
      await client.auth.signOut();
    });
    refreshLabels = bindLabels(el);
  });
}

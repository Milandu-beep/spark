// =====================================================================
// SPARK – Fonction Edge « staff-admin »
// Gestion des comptes de l’équipe, réservée aux administrateurs :
//   create        créer un compte (admin ou adjoint) + son profil
//   set_password  définir un mot de passe provisoire pour un membre
//                 (il devra le changer à sa prochaine connexion)
//   delete        supprimer définitivement un compte
// Chaque action est inscrite au journal d’activité.
// La création de comptes exige la clé secrète du projet : elle ne doit
// jamais être dans le navigateur, d’où cette fonction côté serveur.
//
// Déploiement : Supabase › Edge Functions › Deploy a new function ›
// Via Editor, nom « staff-admin », coller ce fichier, puis désactiver
// « Verify JWT » (la vérification est faite ci-dessous). Voir DOCUMENTATION.md.
// =====================================================================
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Clé secrète : nouvelles clés (SUPABASE_SECRET_KEYS) ou ancienne clé service_role.
function secretKey(): string {
  const keys = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (keys) {
    try { const k = JSON.parse(keys); if (k.default) return k.default; } catch (_) { /* ignore */ }
  }
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  throw new Error("Clé secrète introuvable dans l’environnement de la fonction.");
}

const USERNAME = /^[a-z0-9][a-z0-9._-]{2,29}$/;
const PERMS = ["content", "requests"];
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);

  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // 1. Qui appelle ? (jeton de session de l’utilisateur connecté)
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Non connecté" }, 401);
    const { data: who, error: whoErr } = await admin.auth.getUser(token);
    if (whoErr || !who?.user) return json({ error: "Session invalide" }, 401);
    const { data: me } = await admin.from("staff").select("role, active").eq("user_id", who.user.id).maybeSingle();
    if (!me || !me.active || me.role !== "admin") return json({ error: "Réservé aux administrateurs" }, 403);

    const body = await req.json().catch(() => ({}));
    const action = body.action;
    const log = (act: string, target: string, details: Record<string, unknown> = {}) =>
      admin.from("activity_log").insert({ actor_id: who.user.id, action: act, target, details });

    // 2. Créer un membre
    if (action === "create") {
      const email = clean(body.email, 200).toLowerCase();
      const password = typeof body.password === "string" ? body.password : "";
      const username = clean(body.username, 30).toLowerCase();
      const role = body.role === "admin" ? "admin" : "adjoint";
      const permissions = Array.isArray(body.permissions) ? body.permissions.filter((p: string) => PERMS.includes(p)) : [];
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Adresse e-mail invalide" }, 400);
      if (password.length < 8) return json({ error: "Mot de passe : 8 caractères minimum" }, 400);
      if (!USERNAME.test(username)) return json({ error: "Identifiant : 3 à 30 caractères (a-z, 0-9, . _ -)" }, 400);
      const { data: taken } = await admin.from("staff").select("user_id").eq("username", username).maybeSingle();
      if (taken) return json({ error: "Cet identifiant est déjà utilisé" }, 409);

      const first_name = clean(body.first_name, 80), last_name = clean(body.last_name, 80);
      const { data: created, error: cErr } = await admin.auth.admin.createUser({
        email, password, email_confirm: true, user_metadata: { first_name, last_name },
      });
      if (cErr || !created?.user) return json({ error: cErr?.message || "Création du compte impossible" }, 400);

      const { error: pErr } = await admin.from("staff").insert({
        user_id: created.user.id, username, email, first_name, last_name,
        phone: clean(body.phone, 40) || null, job_title: clean(body.job_title, 80) || null,
        role, permissions, must_change_password: true,
      });
      if (pErr) {
        await admin.auth.admin.deleteUser(created.user.id);
        return json({ error: "Profil non créé : " + pErr.message }, 400);
      }
      await log("team.create", `${first_name} ${last_name} (@${username})`, { user_id: created.user.id, role, permissions });
      return json({ ok: true, user_id: created.user.id });
    }

    // 3. Nouveau mot de passe
    if (action === "set_password") {
      const password = typeof body.password === "string" ? body.password : "";
      if (password.length < 8) return json({ error: "Mot de passe : 8 caractères minimum" }, 400);
      const id = String(body.user_id || "");
      const { error } = await admin.auth.admin.updateUserById(id, { password });
      if (error) return json({ error: error.message }, 400);
      await admin.from("staff").update({ must_change_password: true }).eq("user_id", id);
      await admin.from("password_reset_requests").update({ status: "done" }).eq("user_id", id).eq("status", "pending");
      const { data: m } = await admin.from("staff").select("first_name, last_name, username").eq("user_id", id).maybeSingle();
      await log("team.password", m ? `${m.first_name} ${m.last_name} (@${m.username})` : id, { user_id: id });
      return json({ ok: true });
    }

    // 4. Supprimer un compte (jamais le sien ; le dernier admin est protégé en base)
    if (action === "delete") {
      const id = String(body.user_id || "");
      if (id === who.user.id) return json({ error: "Vous ne pouvez pas supprimer votre propre compte" }, 400);
      const { data: m } = await admin.from("staff").select("first_name, last_name, username").eq("user_id", id).maybeSingle();
      await log("team.delete", m ? `${m.first_name} ${m.last_name} (@${m.username})` : id, { user_id: id });
      const { error: sErr } = await admin.from("staff").delete().eq("user_id", id);
      if (sErr) return json({ error: sErr.message }, 400);
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    return json({ error: "Action inconnue" }, 400);
  } catch (e) {
    return json({ error: (e as Error).message || "Erreur interne" }, 500);
  }
});

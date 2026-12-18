export const root = "https://corral-scout-yyc.roancastle1.chatgpt.site/";
let current = "";
const storageKey = "corralScout.submissionKey.v1";
const validKey = (k) => typeof k === "string" && /^[a-f0-9]{40,64}$/.test(k);
function savedKey() {
  try {
    const key = localStorage.getItem(storageKey);
    return validKey(key) ? key : "";
  } catch {
    return "";
  }
}
function forget() {
  current = "";
  try {
    localStorage.removeItem(storageKey);
    return true;
  } catch {
    return false;
  }
}
if (typeof window !== "undefined")
  window.addEventListener("storage", (e) => {
    if (e.key !== storageKey && e.key !== null) return;
    const field = document.getElementById("accessKey");
    if (
      document.getElementById("rememberSubmission") &&
      field?.value === e.oldValue
    )
      field.value = savedKey();
  });
export function keyField(owner = false) {
  const value = owner ? current : savedKey();
  const input =
    "<label>" +
    (owner ? "Owner key" : "Submission key") +
    '<input type="password" id="accessKey" required autocomplete="off" value="' +
    value +
    '"></label>';
  return owner
    ? input
    : '<div id="submissionAccess">' +
        input +
        '<label><span><input type="checkbox" id="rememberSubmission" checked> Remember on this device</span></label><small>Anyone using this browser can submit photos. Forget the key in Field log → Keys &amp; review.</small></div>';
}
export async function request(path, body, key = "") {
  let r;
  try {
    r = await fetch(root + path, {
      method: body ? "POST" : "GET",
      headers: {
        ...(key ? { "X-Scout-Key": key } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45000),
    });
  } catch {
    throw Error(
      "Could not reach the catalogue. Check your connection and retry.",
    );
  }
  const data = await r.json().catch(() => null);
  if (!r.ok || !data)
    throw Object.assign(
      Error(data?.error || "Request failed. Try fewer photos or retry."),
      { status: r.status },
    );
  if (path !== "submit" && validKey(key)) current = key;
  return data;
}
export async function submit(d, key) {
  const remember =
    globalThis.document?.getElementById("rememberSubmission")?.checked;
  const body = Object.fromEntries(
    [
      "id",
      "lat",
      "lon",
      "date",
      "status",
      "photos",
      "site",
      "work",
      "title",
      "area",
      "credit",
      "artist",
      "description",
      "source",
    ].map((k) => [k, d[k]]),
  );
  const json = JSON.stringify(body);
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(json),
  );
  const receipt = Array.from(new Uint8Array(digest), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  const reply = await request("submit", JSON.parse(json), key.trim());
  if (
    reply.receipt !== receipt ||
    reply.id !== d.id ||
    reply.count !== d.photos.length ||
    !["public", "review", "hidden"].includes(reply.state)
  )
    throw Error(
      "Couldn’t confirm every photo. Your draft is saved. Retry without editing.",
    );
  if (d.photos.length && remember !== undefined) {
    const uploadKey = reply.uploadKey ?? key.trim();
    try {
      if (!remember) localStorage.removeItem(storageKey);
      else if (validKey(uploadKey)) localStorage.setItem(storageKey, uploadKey);
    } catch {
      reply.storageWarning = true;
    }
  }
  return reply;
}
export function manage({ show, esc, $, toast, refresh }) {
  show(
    '<h2>Manage contributions</h2><form id="unlock">' +
      keyField(true) +
      '<button class="primary">Review and manage keys</button></form><button id="forget">Forget key</button>',
  );
  $("forget").onclick = () => {
    $("accessKey").value = "";
    $("forget").textContent = forget()
      ? "Key forgotten on this device"
      : "Clear this browser’s site storage to forget the key";
  };
  $("unlock").onsubmit = async (e) => {
    e.preventDefault();
    const key = $("accessKey").value.trim();
    const action = async (fn) => {
      try {
        await fn();
      } catch (e) {
        toast(e.message);
        const hint = $("keyError");
        if (hint) hint.textContent = e.message;
      }
    };
    const draw = async () => {
      const {
        keys,
        queue,
        messages = [],
      } = await request("review", undefined, key);
      show(
        '<h2>Contributor keys</h2><p>Keep your owner key private. Revoking a key leaves its photos in place.</p><form id="issue"><label>Name<input maxlength="60" name="label" placeholder="Friend"></label><label>Access<select name="tier"><option value="trusted">Trusted · publish immediately</option><option value="review">Review · approve before publishing</option></select></label><button class="primary">Create key</button></form><div id="issued"></div><p id="keyError"></p>' +
          keys
            .map(
              (k) =>
                '<div class="row"><strong>' +
                esc(k.label) +
                " · " +
                esc(k.tier) +
                '</strong><button data-revoke="' +
                esc(k.id) +
                '">Revoke</button></div>',
            )
            .join("") +
          "<h2>For review · " +
          queue.length +
          '</h2><div id="queue"></div>',
      );
      $("issue").onsubmit = (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.target));
        action(async () => {
          const { token } = await request("issue", data, key);
          await draw();
          $("issued").innerHTML =
            "<label>Copy now · shown once<input readonly></label>";
          const field = $("issued").querySelector("input");
          field.value = token;
          field.select();
        });
      };
      document.querySelectorAll("[data-revoke]").forEach(
        (b) =>
          (b.onclick = () =>
            action(async () => {
              if (confirm("Revoke this key?")) {
                await request("revoke", { id: b.dataset.revoke }, key);
                await draw();
              }
            })),
      );
      for (const m of messages) {
        const card = document.createElement("section");
        card.innerHTML =
          "<strong>Correction · " +
          esc(m.subject) +
          "</strong><p>" +
          esc(m.note) +
          "</p><button>Resolve</button>";
        card.querySelector("button").onclick = () =>
          action(async () => {
            await request("resolve", { id: m.id }, key);
            card.remove();
          });
        $("queue").append(card);
      }
      for (const v of queue) {
        const card = document.createElement("section");
        card.className = "stack";
        card.innerHTML =
          "<h3>" +
          esc(v.title) +
          "</h3><p>" +
          [v.status, v.date, v.lat, v.lon, v.artist, v.credit, v.description]
            .map(esc)
            .join(" · ") +
          '</p><div class="row"><button>Publish</button><button>Hide</button></div>';
        $("queue").append(card);
        const buttons = card.querySelectorAll("button");
        buttons.forEach((b, i) => {
          b.disabled = !i;
          b.onclick = () =>
            action(async () => {
              await request("moderate", { id: v.id, publish: i === 0 }, key);
              card.remove();
              await refresh();
              await draw();
            });
        });
        for (const photo of v.photos) {
          const r = await fetch(root + "photo/" + photo, {
            headers: { "X-Scout-Key": key },
          });
          if (!r.ok) throw Error("Photo could not load");
          const img = new Image();
          img.style.width = "100%";
          img.onload = () => URL.revokeObjectURL(img.src);
          img.src = URL.createObjectURL(await r.blob());
          await img.decode();
          card.insertBefore(img, card.lastChild);
        }
        buttons[0].disabled = false;
      }
    };
    await action(draw);
  };
  $("unlock").insertAdjacentHTML("afterend", '<p id="keyError"></p>');
}

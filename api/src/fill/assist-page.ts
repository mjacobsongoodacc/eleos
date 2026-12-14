/** The rep's screen for agent assist. One self-contained page, served by the API at /api/fill/assist. */
export const ASSIST_PAGE = /* html */ `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Eleos agent assist: Medicaid application, pages 1-2</title>
<style>
  :root { --ink:#1d2433; --muted:#5d6678; --line:#e3e6ec; --bg:#f6f7f9; --card:#fff; --blue:#0a6fb3; --green:#1f7a4d; --amber:#a15c00; --red:#b42318; --gray:#8a93a3; }
  * { box-sizing: border-box; }
  body { margin:0; font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif; color:var(--ink); background:var(--bg); }
  header { padding:18px 28px; background:#fff; border-bottom:1px solid var(--line); display:flex; align-items:baseline; gap:16px; flex-wrap:wrap; }
  header h1 { font-size:19px; margin:0; }
  header p { margin:0; color:var(--muted); font-size:14px; }
  main { display:grid; grid-template-columns:minmax(320px, 0.8fr) 1.2fr; gap:20px; padding:20px 28px; align-items:start; }
  @media (max-width: 980px) { main { grid-template-columns:1fr; } }
  section { background:var(--card); border:1px solid var(--line); border-radius:10px; padding:16px 18px; }
  h2 { font-size:15px; margin:0 0 10px; }
  textarea { width:100%; min-height:440px; font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace; border:1px solid var(--line); border-radius:8px; padding:10px; resize:vertical; }
  .row { display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin:10px 0 0; }
  button { font:inherit; border:1px solid var(--line); background:#fff; border-radius:8px; padding:7px 12px; cursor:pointer; }
  button.primary { background:var(--blue); color:#fff; border-color:var(--blue); }
  button:disabled { opacity:.55; cursor:default; }
  button.rec { color:var(--red); border-color:#f1c0bb; }
  .hint { color:var(--muted); font-size:13px; margin:8px 0 0; }
  .summary { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px; }
  .pill { font-size:12px; border-radius:999px; padding:2px 9px; border:1px solid currentColor; white-space:nowrap; }
  .filled { color:var(--green); } .confirm { color:var(--amber); } .missing { color:var(--red); } .optional, .skipped { color:var(--gray); } .paper_only { color:var(--blue); } .ok { color:var(--green); }
  table { width:100%; border-collapse:collapse; }
  th { text-align:left; font-size:12px; color:var(--muted); font-weight:600; padding:6px 6px; border-bottom:1px solid var(--line); }
  td { padding:7px 6px; border-bottom:1px solid var(--line); vertical-align:top; font-size:14px; }
  tr.page td { background:#f0f4f8; font-weight:600; font-size:13px; }
  td.q { color:var(--muted); width:38px; }
  td.val input[type=text], td.val select { width:100%; font:inherit; padding:4px 6px; border:1px solid var(--line); border-radius:6px; }
  td.val label { display:inline-block; margin-right:10px; font-size:13px; }
  .ev { color:var(--muted); font-size:12px; font-style:italic; margin-top:3px; }
  .ask { color:var(--red); font-size:12px; margin-top:3px; }
  .note { color:var(--amber); font-size:12px; margin-top:3px; }
  tr.is-missing td.val input, tr.is-missing td.val select { border-color:#f1c0bb; background:#fff8f7; }
  tr.is-confirm td.val input, tr.is-confirm td.val select { border-color:#f3d7a7; background:#fffaf0; }
  .privacy { background:#eef6fc; border:1px solid #cfe5f5; color:#0b4a75; border-radius:8px; padding:8px 10px; font-size:13px; margin-bottom:12px; }
  .empty { color:var(--muted); padding:40px 0; text-align:center; }
  .conf { font-size:12px; color:var(--muted); white-space:nowrap; }
  .toggle { font-size:13px; color:var(--muted); }
</style>
</head>
<body>
<header>
  <h1>Eleos agent assist</h1>
  <p>Louisiana Medicaid application (BHSF Form 1-A, rev. 3/1/2026), printed pages 1 and 2. Eleos proposes, the rep confirms, a person submits.</p>
</header>
<main>
  <section>
    <h2>1. The call</h2>
    <textarea id="transcript" placeholder="Paste a call transcript here, record the call, or load the sample call."></textarea>
    <div class="row">
      <button id="sample">Load sample call</button>
      <button id="record" class="rec">Record call</button>
      <label class="toggle"><input type="file" id="audio" accept="audio/*" hidden><button id="upload" type="button">Upload audio</button></label>
      <span id="recState" class="hint"></span>
    </div>
    <div class="row"><button id="read" class="primary">Read the call and fill the form</button><span id="readState" class="hint"></span></div>
    <p class="hint">Nothing is saved: the transcript and answers stay in this page. If someone reads out a Social Security number, it's removed before the AI sees the call. SSNs and document numbers are never taken on a call; the applicant writes them on paper.</p>
  </section>
  <section>
    <h2>2. Confirm each answer with the caller</h2>
    <div id="out"><div class="empty">Answers show up here after Eleos reads the call.</div></div>
  </section>
</main>
<script>
const $ = (s) => document.querySelector(s);
const api = (p) => location.pathname.replace(/\\/assist\\/?$/, "") + p;
let fields = [];   // FieldResult[] from the server
let privacy = null;
const confirmed = new Set();

$("#sample").onclick = async () => { $("#transcript").value = await (await fetch(api("/sample"))).text(); };

// ---- recording -> Whisper transcript (the server masks SSNs in it) ----
let rec = null, chunks = [];
$("#record").onclick = async () => {
  if (rec) { rec.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    rec = new MediaRecorder(stream, { audioBitsPerSecond: 24000 });
    chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      $("#record").textContent = "Record call"; rec = null;
      await transcribe(new Blob(chunks, { type: chunks[0]?.type || "audio/webm" }), "call.webm");
    };
    rec.start();
    $("#record").textContent = "Stop recording";
    $("#recState").textContent = "Recording. Talk through the questions, then press Stop.";
  } catch (e) { $("#recState").textContent = "Couldn't open the microphone: " + e.message; }
};
$("#upload").onclick = () => $("#audio").click();
$("#audio").onchange = (e) => { const f = e.target.files[0]; if (f) transcribe(f, f.name); };

async function transcribe(blob, name) {
  if (blob.size > 25 * 1024 * 1024) { $("#recState").textContent = "That recording is over 25 MB. Try a shorter one."; return; }
  $("#recState").textContent = "Transcribing...";
  const fd = new FormData(); fd.append("audio", blob, name);
  const res = await fetch(api("/transcribe"), { method: "POST", body: fd });
  const j = await res.json();
  if (!res.ok) { $("#recState").textContent = j.error || "Transcription failed"; return; }
  $("#transcript").value = ($("#transcript").value ? $("#transcript").value + "\\n" : "") + j.text;
  const how = j.provider === "assemblyai" ? "AssemblyAI" + (j.speakers > 1 ? ", " + j.speakers + " speakers" : "") + (j.translated ? ", translated from " + j.language + " to English" : "") : "Whisper";
  $("#recState").textContent = "Done (" + how + "). " + (j.privacy?.masked ? "A Social Security number was removed from the transcript. " : "") + "Check the transcript, then read the call.";
}

// ---- read the call ----
$("#read").onclick = async () => {
  const transcript = $("#transcript").value.trim();
  if (!transcript) { $("#readState").textContent = "Paste or record a call first."; return; }
  $("#read").disabled = true; $("#readState").textContent = "Reading the call...";
  const t0 = performance.now();
  try {
    const res = await fetch(api("/extract"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ transcript }) });
    const j = await res.json();
    if (!res.ok) throw new Error(j.error || "Server error");
    fields = j.fields; privacy = j.privacy; confirmed.clear();
    $("#readState").textContent = "Read in " + ((performance.now() - t0) / 1000).toFixed(1) + "s.";
    render();
  } catch (e) { $("#readState").textContent = e.message; }
  finally { $("#read").disabled = false; }
};

const LABEL = { filled: "Heard", confirm: "Check", missing: "Ask", optional: "Optional", skipped: "Skip", paper_only: "On paper" };
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function input(f) {
  const v = f.value;
  if (f.status === "paper_only") return '<span class="paper_only">Applicant writes this on the paper form</span>';
  if (f.kind === "yesno" || f.kind === "choice") {
    const opts = f.kind === "yesno" ? [["yes","Yes"],["no","No"]] : f.options.map((o) => [o, o]);
    return '<select data-id="' + f.id + '"><option value=""></option>' + opts.map(([k, l]) => '<option value="' + esc(k) + '"' + (v === k ? " selected" : "") + ">" + esc(l) + "</option>").join("") + "</select>";
  }
  if (f.kind === "multi") {
    const have = new Set(Array.isArray(v) ? v : []);
    return f.options.map((o) => '<label><input type="checkbox" data-id="' + f.id + '" value="' + esc(o) + '"' + (have.has(o) ? " checked" : "") + "> " + esc(o) + "</label>").join("");
  }
  return '<input type="text" data-id="' + f.id + '" value="' + esc(v) + '">';
}

function render() {
  const visible = fields.filter((f) => f.status !== "skipped");
  const count = (s) => fields.filter((f) => f.status === s).length;
  const needsRep = visible.filter((f) => (f.status === "filled" || f.status === "confirm") && !confirmed.has(f.id)).length;
  let h = "";
  if (privacy?.masked) h += '<div class="privacy">A Social Security number was said on this call. It was removed before Eleos read the call, and it will not go on the form. The applicant writes it on paper.</div>';
  h += '<div class="summary">' +
    '<span class="pill filled">' + count("filled") + " heard</span>" +
    '<span class="pill confirm">' + count("confirm") + " to check</span>" +
    '<span class="pill missing">' + count("missing") + " still to ask</span>" +
    '<span class="pill ok">' + confirmed.size + " confirmed by rep</span>" +
    '<span class="pill skipped">' + count("skipped") + " don't apply</span></div>";
  h += '<table><thead><tr><th></th><th>Question</th><th style="width:38%">Answer</th><th>AI</th><th>Rep</th></tr></thead><tbody>';
  for (const page of [1, 2]) {
    h += '<tr class="page"><td colspan="5">Printed page ' + page + (page === 1 ? ": Step 1, about you" : ": Step 2, Person 1") + "</td></tr>";
    for (const f of visible.filter((x) => x.page === page)) {
      const conf = f.value !== null && f.status !== "paper_only" ? Math.round(f.confidence * 100) + "%" : "";
      const sub = (f.evidence ? '<div class="ev">"' + esc(f.evidence) + '"</div>' : "") +
        (f.status === "missing" ? '<div class="ask">Ask: "' + esc(f.ask) + '"</div>' : "") +
        (f.note && f.status !== "paper_only" ? '<div class="note">' + esc(f.note) + "</div>" : "");
      const canConfirm = f.status === "filled" || f.status === "confirm";
      h += '<tr class="is-' + f.status + '"><td class="q">' + esc(f.number) + "</td><td>" + esc(f.label) +
        ' <span class="pill ' + f.status + '">' + LABEL[f.status] + "</span></td>" +
        '<td class="val">' + input(f) + sub + "</td>" +
        '<td class="conf">' + conf + "</td>" +
        "<td>" + (canConfirm ? '<input type="checkbox" title="Confirmed with the caller" data-confirm="' + f.id + '"' + (confirmed.has(f.id) ? " checked" : "") + ">" : "") + "</td></tr>";
    }
  }
  h += "</tbody></table>";
  h += '<div class="row"><button id="pdf" class="primary">Download filled PDF</button><span class="hint" id="pdfState">' +
    (needsRep ? needsRep + " answers not yet confirmed with the caller." : "Every answer is confirmed.") + "</span></div>";
  $("#out").innerHTML = h;
  $("#out").querySelectorAll("[data-id]").forEach((el) => el.addEventListener("change", onEdit));
  $("#out").querySelectorAll("[data-confirm]").forEach((el) => el.addEventListener("change", (e) => {
    const id = e.target.dataset.confirm; e.target.checked ? confirmed.add(id) : confirmed.delete(id); render();
  }));
  $("#pdf").onclick = downloadPdf;
}

function currentValues() {
  const values = {};
  for (const f of fields) values[f.id] = f.value;
  return values;
}

async function onEdit(e) {
  const id = e.target.dataset.id;
  const f = fields.find((x) => x.id === id);
  if (f.kind === "multi") f.value = [...document.querySelectorAll('[data-id="' + id + '"]:checked')].map((x) => x.value);
  else f.value = e.target.value.trim() || null;
  f.confidence = 1; f.note = undefined; confirmed.add(id); // typed by the rep = confirmed
  const confidence = {}; for (const x of fields) if (x.value !== null) confidence[x.id] = x.confidence;
  const res = await fetch(api("/review"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ values: currentValues(), confidence }) });
  const j = await res.json();
  const byId = new Map(fields.map((x) => [x.id, x]));
  fields = j.fields.map((n) => ({ ...n, evidence: byId.get(n.id)?.evidence ?? null, note: byId.get(n.id)?.note }));
  render();
}

async function downloadPdf() {
  $("#pdfState").textContent = "Filling the PDF...";
  const res = await fetch(api("/pdf"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ values: currentValues() }) });
  if (!res.ok) { $("#pdfState").textContent = "Couldn't make the PDF."; return; }
  const url = URL.createObjectURL(await res.blob());
  window.open(url + "#page=3", "_blank");
  $("#pdfState").textContent = "Opened the filled form (it starts on PDF page 3). It stays editable.";
}
</script>
</body>
</html>`;

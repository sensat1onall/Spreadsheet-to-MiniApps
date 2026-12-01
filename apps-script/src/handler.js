// One request from the page -> { response, userWrite }. Pure: every outside
// thing (token, clock, sheets, HMAC) comes in through env, so it runs in tests.
// Order matters: nobody gets near the data sheet before passing the access check.

function reply_(response, userWrite) {
  return { response: response, userWrite: userWrite };
}

function handleRequest(body, env) {
  var initData = body && typeof body.initData === "string" ? body.initData : "";
  if (!env.botToken) return reply_({ status: "error", code: "NO_TOKEN" }, null);

  var check = verifyInitData(initData, env.botToken, env.nowSec, env.hmac);
  if (!check.ok) return reply_({ status: "error", code: "BAD_INITDATA" }, null);

  var user = check.user;
  var name = [user.first_name, user.last_name].filter(function (s) { return s; }).join(" ").trim();
  var notApproved = { status: "not_approved", name: name, contact: env.settings.contact || "" };
  var access = decideAccess(env.usersRows, user.id);
  if (access.kind === "new") {
    return reply_(notApproved, {
      kind: "append",
      row: [String(user.id), safeCellText(name), safeCellText(user.username || ""), false, env.nowISO, ""]
    });
  }
  if (access.kind !== "approved") return reply_(notApproved, null);

  var touch = { kind: "touch", rowIndex: access.rowIndex };
  var canEdit = access.canEdit === true;
  if (!env.settings.dataSheetId) return reply_({ status: "error", code: "NO_DATA_SHEET" }, touch);

  var action = body && body.action;
  if (action === "edit") return reply_(handleEdit_(body, env, user, name, canEdit), touch);
  if (action === "export") return reply_(handleExport_(body, env, user), touch);
  return reply_(datasetReply_(env, canEdit), touch);
}

// The full dataset for an approved person, or the reason it can't be read.
function datasetReply_(env, canEdit) {
  var tabs;
  try {
    tabs = env.readDataTabs();
  } catch (e) {
    return { status: "error", code: "DATA_SHEET_UNREACHABLE" };
  }
  var ds = buildDataset(tabs, {
    todayISO: env.todayISO,
    defaultFeePct: env.settings.defaultFeePct,
    truckFees: env.truckFees,
    ignoreTabs: env.settings.ignoreTabs
  });
  return {
    status: "ok",
    generatedAt: env.nowISO,
    settings: { targetRpm: env.settings.targetRpm, contact: env.settings.contact || "" },
    me: { canEdit: canEdit },
    trucks: ds.trucks,
    weeks: ds.weeks,
    loads: ds.loads,
    blocks: ds.blocks,
    warnings: ds.warnings
  };
}

// Change, add or delete a load. Only people with Can edit; values are checked
// here and the sheet write itself (env.applyEdit) re-checks the row under a lock.
function handleEdit_(body, env, user, name, canEdit) {
  if (!canEdit) return { status: "error", code: "NOT_ALLOWED" };
  if (EDIT_OPS.indexOf(body.op) < 0) return { status: "error", code: "BAD_VALUES", message: "Unknown change" };
  var values = null;
  if (body.op !== "delete") {
    var checked = validateValues(body.values);
    if (!checked.ok) return { status: "error", code: "BAD_VALUES", message: checked.message };
    values = checked.values;
  }
  var result = env.applyEdit({
    op: body.op,
    ref: body.ref || null,
    block: body.block || null,
    expected: body.expected || null,
    values: values,
    user: { id: user.id, name: name }
  });
  if (!result || result.error) return { status: "error", code: (result && result.error) || "SERVER_ERROR" };
  var fresh = datasetReply_(env, canEdit);
  if (fresh.status === "ok") fresh.saved = true;
  return fresh;
}

// Download: the page sends the tables; the file only ever goes to the asker's own chat.
function handleExport_(body, env, user) {
  var job = validateExport(body);
  if (!job.ok) return { status: "error", code: job.code };
  if (!env.rateLimit(user.id)) return { status: "error", code: "TOO_MANY" };
  var result = env.sendExport({
    format: job.format,
    title: job.title,
    fileName: safeFileName(job.fileName, job.format),
    tables: job.tables,
    chatId: user.id
  });
  if (!result || result.error) return { status: "error", code: (result && result.error) || "EXPORT_FAILED" };
  return { status: "sent" };
}

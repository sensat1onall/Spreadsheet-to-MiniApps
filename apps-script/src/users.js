// Who may see the data: the App Users tab (rows without the header).
// Columns: Telegram ID | Name | Username | Approved (checkbox) | First seen | Last seen | Can edit (checkbox)

var MAX_PENDING_USERS = 50;

function decideAccess(rows, userId, maxPending) {
  var limit = maxPending === undefined ? MAX_PENDING_USERS : maxPending;
  var id = String(userId).trim();
  var pending = 0;
  for (var i = 0; i < rows.length; i++) {
    var rowId = String(rows[i][0] == null ? "" : rows[i][0]).trim();
    var approved = rows[i][3] === true;
    if (rowId === id) {
      return approved ? { kind: "approved", rowIndex: i, canEdit: rows[i][6] === true } : { kind: "pending", rowIndex: i };
    }
    if (rowId && !approved) pending++;
  }
  return pending >= limit ? { kind: "full" } : { kind: "new" };
}

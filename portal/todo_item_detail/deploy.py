#!/usr/bin/env python3
"""Deploy the Todo Item Detail widget and page to ServiceNow."""

import json
import urllib.request
import urllib.parse
import base64
import sys

BASE_URL = "https://dev388586.service-now.com"
USER = "admin"
PASS = "X$aL=3g7hNFq"

auth = base64.b64encode(f"{USER}:{PASS}".encode()).decode()
HEADERS = {
    "Authorization": f"Basic {auth}",
    "Content-Type": "application/json",
    "Accept": "application/json",
}

def api(method, path, body=None):
    url = BASE_URL + path
    data = json.dumps(body).encode() if body else None
    req = urllib.request.Request(url, data=data, headers=HEADERS, method=method)
    try:
        with urllib.request.urlopen(req) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        print(f"  HTTP {e.code}: {e.read().decode()[:300]}")
        return None

def upsert(table, query, payload):
    path = f"/api/now/table/{table}?sysparm_query={urllib.parse.quote(query)}&sysparm_fields=sys_id&sysparm_limit=1"
    res = api("GET", path)
    if res and res.get("result"):
        sys_id = res["result"][0]["sys_id"]
        print(f"  Updating {table} [{sys_id}]")
        r = api("PATCH", f"/api/now/table/{table}/{sys_id}", payload)
        return sys_id if r else None
    else:
        print(f"  Creating {table}")
        r = api("POST", f"/api/now/table/{table}", payload)
        if r and r.get("result"):
            return r["result"]["sys_id"]
        return None

# ── Widget ──────────────────────────────────────────────────────────────────

WIDGET_ID   = "todo-item-detail"
WIDGET_NAME = "Todo Item Detail"

WIDGET_TEMPLATE = r"""
<div class="todo-detail-card" ng-if="!c.data.error">

  <!-- Config-driven title -->
  <h4 class="todo-detail-title">{{c.data.title}}</h4>

  <!-- Linked record (number - short_description as blue link) -->
  <div ng-if="c.data.recordLink" class="todo-record-link-row">
    <a ng-href="{{c.data.recordLink.url}}" class="todo-record-link">
      {{c.data.recordLink.text}}
    </a>
  </div>

  <!-- number  |  Overdue X days (or status) -->
  <div class="todo-subtitle-row">
    <span class="todo-number" ng-if="c.data.subtitle.number">{{c.data.subtitle.number}}</span>
    <span class="todo-overdue" ng-if="c.data.subtitle.overdue">
      <i class="fa fa-exclamation-circle"></i> {{c.data.subtitle.overdue}}
    </span>
    <span class="todo-status-text" ng-if="!c.data.subtitle.overdue && c.data.subtitle.status">
      {{c.data.subtitle.status}}
    </span>
  </div>

  <!-- Extra detail fields beyond the first two -->
  <div ng-if="c.data.extraFields.length > 0" class="todo-extra-fields">
    <div ng-repeat="f in c.data.extraFields" class="todo-field-row">
      <span class="todo-field-label">{{f.label}}:</span>
      <span class="todo-field-value">{{f.value}}</span>
    </div>
  </div>

  <!-- Approval section: question + textarea + buttons -->
  <div ng-if="c.data.isApproval && !c.data.isPosted" class="todo-approval-section">
    <p class="todo-approval-question">{{c.data.approvalQuestion}}</p>
    <textarea class="form-control todo-comments"
              rows="4"
              ng-model="c.comments"
              placeholder="${If you are rejecting the request, provide the reason here.}">
    </textarea>
    <div class="todo-action-buttons">
      <button class="btn btn-default" ng-click="c.onAction('rejected')">
        ${Reject}
      </button>
      <button class="btn btn-primary" ng-click="c.onAction('approved')">
        ${Approve}
      </button>
    </div>
  </div>

  <!-- Post-action confirmation -->
  <div ng-if="c.data.isApproval && c.data.isPosted" class="todo-posted">
    <i class="fa fa-check-circle text-success"></i>
    <strong>{{c.data.postedCaption}}</strong>
    <span ng-if="c.data.postedComment" class="todo-posted-comment"> — {{c.data.postedComment}}</span>
  </div>

</div>

<div class="alert alert-danger m-t" ng-if="c.data.error">
  <i class="fa fa-exclamation-triangle m-r-xs"></i> {{c.data.error}}
</div>
"""

WIDGET_SERVER = r"""
(function() {
    var configId = $sp.getParameter('config_id');
    var itemId   = $sp.getParameter('item_id');

    if (!configId || !itemId) {
        data.error = 'Missing URL parameters: config_id and item_id are required.';
        return;
    }

    // ── Load config from sn_hr_sp_todos_config ───────────────────────────────
    var cfg = new GlideRecord('sn_hr_sp_todos_config');
    if (!cfg.get(configId)) {
        data.error = 'No sn_hr_sp_todos_config record found for config_id=' + configId;
        return;
    }

    var tableName    = cfg.getValue('table');
    var titleType    = cfg.getValue('title_type');
    var customTitle  = cfg.getDisplayValue('custom_title');
    var titleField   = cfg.getValue('title_field');
    var detailType   = cfg.getValue('detail_type');
    var detailFields = cfg.getValue('detail_fields') || '';
    var customDetail = cfg.getDisplayValue('custom_detail');
    var linkToTask   = cfg.getValue('link_to_task') === 'true';

    // ── Load item record ─────────────────────────────────────────────────────
    var item = new GlideRecordSecure(tableName);
    if (!item.get(itemId)) {
        data.error = 'Record not found: table=' + tableName + ', sys_id=' + itemId;
        return;
    }

    // ── Handle approve / reject submission ───────────────────────────────────
    if (input && input.action && tableName === 'sysapproval_approver') {
        var approval = new GlideRecord('sysapproval_approver');
        if (approval.get(itemId)) {
            approval.state    = input.action;   // 'approved' or 'rejected'
            approval.comments = input.comments || '';
            approval.update();
            data.isPosted      = true;
            data.postedCaption = input.action === 'approved'
                ? gs.getMessage('Request Approved')
                : gs.getMessage('Request Rejected');
            data.postedComment = input.comments || '';
        }
    }

    // ── Title (config-driven by title_type) ──────────────────────────────────
    if (titleType === 'custom') {
        data.title = customTitle;
    } else if (titleField) {
        data.title = item.getDisplayValue(titleField);
    } else {
        data.title = item.getDisplayValue();
    }

    // ── Build field list from detail_fields ──────────────────────────────────
    var fieldList = [];
    if (detailType !== 'custom' && detailFields) {
        detailFields.split(',').forEach(function(f) {
            var fp = f.trim();
            if (fp) fieldList.push(fp);
        });
    }

    // ── Linked record row: field[0] + field[1] combined as a blue link ────────
    // GlideRecord.getDisplayValue(dotPath) correctly dot-walks references.
    data.recordLink = null;
    if (fieldList.length > 0 && linkToTask) {
        var numberVal = item.getDisplayValue(fieldList[0]) || '';
        var descVal   = fieldList.length > 1 ? (item.getDisplayValue(fieldList[1]) || '') : '';
        var linkText  = descVal ? numberVal + ' - ' + descVal : numberVal;

        var targetSysId = itemId;
        var targetTable = tableName;
        if (tableName === 'sysapproval_approver' && !gs.nil(item.sysapproval)) {
            targetSysId = item.sysapproval.toString();
            var refGr = item.sysapproval.getRefRecord();
            if (refGr) targetTable = refGr.getTableName() || 'task';
        }
        if (linkText) {
            data.recordLink = {
                text: linkText,
                url:  '?id=ticket&table=' + targetTable + '&sys_id=' + targetSysId
            };
        }
    }

    // ── Subtitle: number + overdue (config field[0] gives the number) ─────────
    var numberDisplay = fieldList.length > 0 ? (item.getDisplayValue(fieldList[0]) || '') : '';
    var overdueText   = '';
    var statusText    = '';

    // Overdue: compare due_date of the item or its linked task
    try {
        var dueDt = null;
        if (!gs.nil(item.due_date) && item.due_date.toString())
            dueDt = new GlideDateTime(item.due_date.toString());
        else if (tableName === 'sysapproval_approver' && !gs.nil(item.sysapproval)) {
            var ref = item.sysapproval.getRefRecord();
            if (ref && !gs.nil(ref.due_date) && ref.due_date.toString())
                dueDt = new GlideDateTime(ref.due_date.toString());
        }
        if (dueDt) {
            var now2 = new GlideDateTime();
            if (now2.compareTo(dueDt) > 0) {
                var diffDur = GlideDateTime.subtract(dueDt, now2);
                var days    = Math.floor(Math.abs(diffDur.getDayPart()));
                overdueText = gs.getMessage('Overdue {0} days', [days]);
            }
        }
    } catch(eOd) {}

    if (!overdueText) {
        try { statusText = item.getDisplayValue('state') || ''; } catch(e) {}
    }

    data.subtitle = { number: numberDisplay, overdue: overdueText, status: statusText };

    // ── Extra fields (beyond first two) ──────────────────────────────────────
    data.extraFields = [];
    for (var i = 2; i < fieldList.length; i++) {
        var fp   = fieldList[i];
        var segs = fp.split('.');
        var lbl  = segs[segs.length - 1].replace(/_/g, ' ');
        lbl = lbl.charAt(0).toUpperCase() + lbl.slice(1);
        data.extraFields.push({ label: lbl, value: item.getDisplayValue(fp) || '' });
    }

    // ── Approval section ──────────────────────────────────────────────────────
    data.isApproval = (tableName === 'sysapproval_approver');
    if (data.isApproval && !data.isPosted) {
        var shortDesc = item.getDisplayValue('sysapproval.short_description') || item.getDisplayValue(fieldList[0]) || '';
        data.approvalQuestion = gs.getMessage('Do you want to approve the following: {0}?', [shortDesc]);
        data.isPosted = (item.getValue('state') !== 'requested');
        if (data.isPosted) {
            data.postedCaption = item.getDisplayValue('state');
            data.postedComment = item.getDisplayValue('comments') || '';
        }
    }
})();
"""

WIDGET_CLIENT = r"""
api.controller = function($scope, spUtil) {
    var c = this;
    c.comments = '';

    c.onAction = function(state) {
        if (state === 'rejected' && !c.comments) {
            spUtil.addErrorMessage('Please provide a reason for rejecting the request.');
            return;
        }
        c.data.action   = state;
        c.data.comments = c.comments;
        c.server.update().then(function() {
            spUtil.scrollTop();
        });
    };
};
"""

WIDGET_CSS = r"""
.todo-detail-card {
  background: #fff;
  border-radius: 4px;
  padding: 24px 28px 28px;
  max-width: 860px;
  margin: 0 auto;
}

.todo-detail-title {
  font-size: 1.05em;
  font-weight: 400;
  color: #333;
  margin: 0 0 10px;
}

.todo-record-link-row {
  margin-bottom: 6px;
}

.todo-record-link {
  color: #337ab7;
  font-size: 0.93em;
  text-decoration: none;
  word-break: break-word;
}
.todo-record-link:hover { text-decoration: underline; }

.todo-subtitle-row {
  display: flex;
  align-items: center;
  gap: 20px;
  font-size: 0.87em;
  color: #555;
  margin-bottom: 24px;
}

.todo-number { font-weight: 600; color: #333; }

.todo-overdue { color: #c0392b; }

.todo-status-text { color: #777; }

.todo-extra-fields { margin-bottom: 18px; }

.todo-field-row {
  font-size: 0.9em;
  margin-bottom: 5px;
}
.todo-field-label { font-weight: 600; color: #555; margin-right: 5px; }
.todo-field-value  { color: #333; }

.todo-approval-section { margin-top: 4px; }

.todo-approval-question {
  font-size: 0.93em;
  color: #333;
  margin-bottom: 14px;
}

.todo-comments {
  margin-bottom: 16px;
  resize: vertical;
}

.todo-action-buttons {
  display: flex;
  gap: 10px;
}

.todo-posted {
  margin-top: 16px;
  font-size: 0.95em;
  color: #333;
}
.todo-posted-comment { color: #666; }
"""

# ── Page ────────────────────────────────────────────────────────────────────

PAGE_ID    = "todo_item_detail"
PAGE_TITLE = "Todo Item Detail"

def main():
    print("=== Deploying Todo Item Detail ===\n")

    # 1. Widget
    print("1. Widget:", WIDGET_NAME)
    widget_sid = upsert("sp_widget", "id=" + WIDGET_ID, {
        "id"            : WIDGET_ID,
        "name"          : WIDGET_NAME,
        "template"      : WIDGET_TEMPLATE,
        "script"        : WIDGET_SERVER,
        "client_script" : WIDGET_CLIENT,
        "css"           : WIDGET_CSS,
    })
    if not widget_sid:
        print("  FAILED"); sys.exit(1)
    print(f"  sys_id = {widget_sid}")

    # 2. Page (upsert by id)
    print("\n2. Page:", PAGE_TITLE)
    page_sid = upsert("sp_page", "id=" + PAGE_ID, {
        "id"    : PAGE_ID,
        "title" : PAGE_TITLE,
    })
    if not page_sid:
        print("  FAILED"); sys.exit(1)
    print(f"  sys_id = {page_sid}")

    # 3. Layout: container → row → column → widget instance
    print("\n3. Page layout…")

    def get_or_create(table, query, create_body):
        res = api("GET", f"/api/now/table/{table}?sysparm_query={urllib.parse.quote(query)}&sysparm_fields=sys_id&sysparm_limit=1")
        if res and res.get("result"):
            return res["result"][0]["sys_id"]
        r = api("POST", f"/api/now/table/{table}", create_body)
        return r["result"]["sys_id"] if r and r.get("result") else None

    container_sid = get_or_create("sp_container", f"sp_page={page_sid}",
                                  {"sp_page": page_sid, "order": 100, "width": "container"})
    print(f"  container = {container_sid}")

    row_sid = get_or_create("sp_row", f"sp_container={container_sid}",
                            {"sp_container": container_sid, "order": 100})
    print(f"  row = {row_sid}")

    col_sid = get_or_create("sp_column", f"sp_row={row_sid}",
                            {"sp_row": row_sid, "order": 100, "sp_widget_size": "12"})
    print(f"  column = {col_sid}")

    inst_sid = get_or_create("sp_instance",
                             f"sp_column={col_sid}^sp_widget={widget_sid}",
                             {"sp_column": col_sid, "sp_widget": widget_sid, "order": 100})
    print(f"  instance = {inst_sid}")

    print(f"""
=== DONE ===

Open one todo item on the portal (example — Approvals config):
  https://dev388586.service-now.com/sp?id={PAGE_ID}&config_id=23fb71a8731023002ceb31d7caf6a7b6&item_id=<approval_sys_id>

Or on MLM portal:
  https://dev388586.service-now.com/mlm?id={PAGE_ID}&config_id=23fb71a8731023002ceb31d7caf6a7b6&item_id=<approval_sys_id>

All sn_hr_sp_todos_config sys_ids:
  Approvals           23fb71a8731023002ceb31d7caf6a7b6
  UR Approvals        42778ed3537200101db6ddeeff7b12d3
  Approvals-Completed a9f7af0f238f23007e45ff5e17bf65d3
""")

if __name__ == "__main__":
    main()

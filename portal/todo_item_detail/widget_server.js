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

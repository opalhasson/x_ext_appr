/**
 * Business Rule: EAG Approval Decision
 * Table:  sysapproval_approver
 * When:   after update
 * Filter: state IN approved,rejected ^ source_table = x_ext_appr_stage
 * sys_id: 13cfb5c1c3a90b541c70bf0d05013186
 *
 * When a native approval decision is made for an EAG stage:
 *   - Syncs the decision back to x_ext_appr_approver
 *   - Advances the request (all approved) or rejects it (any rejected)
 */
if (current.source_table != 'x_ext_appr_stage') return;

var stageGr = new GlideRecord('x_ext_appr_stage');
if (!stageGr.get(current.sysapproval.toString())) return;

var requestSysId = stageGr.u_request.toString();
var stageSysId   = stageGr.sys_id.toString();

// Sync decision back to EAG approver record
var appGr = new GlideRecord('x_ext_appr_approver');
appGr.addQuery('u_stage', stageSysId);
appGr.addQuery('u_approver', current.approver.toString());
appGr.query();
if (appGr.next()) {
    appGr.u_status        = (current.state == 'approved') ? 'approved' : 'rejected';
    appGr.u_decision_date = new GlideDateTime();
    appGr.u_comments      = current.comments.toString();
    appGr.update();
}

var mgr = new ExternalApprovalManager();

if (current.state == 'rejected') {
    mgr.rejectStage(stageSysId, requestSysId);
    return;
}

if (current.state == 'approved') {
    // Check if all approvers in this stage are now done
    var pendingAgg = new GlideAggregate('x_ext_appr_approver');
    pendingAgg.addQuery('u_stage', stageSysId);
    pendingAgg.addQuery('u_status', 'pending');
    pendingAgg.addAggregate('COUNT');
    pendingAgg.query();
    var pending = 0;
    if (pendingAgg.next()) pending = parseInt(pendingAgg.getAggregate('COUNT'));

    if (pending === 0) {
        stageGr.u_status = 'approved';
        stageGr.update();
        mgr.advanceRequest(requestSysId);
    }
}

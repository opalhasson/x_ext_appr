/**
 * Scripted REST API — External Approval Gateway
 * Operation: Replace Approver
 * Method:    PUT
 * URI:       /{request_sys_id}/stages/{stage_order}/approvers
 * Full URL:  https://dev388586.service-now.com/api/1359466/ext_approval_gateway/{request_sys_id}/stages/{stage_order}/approvers
 * sys_id:    42104281c3a90b541c70bf0d05013125
 *
 * Request body:
 * {
 *   "current_approver": "1000123",   // employee number of approver to replace
 *   "new_approver":     "1000999"    // employee number of replacement
 * }
 *
 * Success: HTTP 200 — { success, request_sys_id, stage_order, old_approver, new_approver, new_approver_sys_id }
 * Errors:  HTTP 400/404 with { success: false, error: "..." }
 */
(function process(/*RESTAPIRequest*/ request, /*RESTAPIResponse*/ response) {
    var requestSysId = request.pathParams.request_sys_id;
    var stageOrder   = request.pathParams.stage_order;
    var body         = request.body.data;

    if (!body || !body.current_approver || !body.new_approver) {
        response.setStatus(400);
        response.setBody({ success: false, error: 'current_approver and new_approver (employee numbers) are required' });
        return;
    }

    var requestGr = new GlideRecord('x_ext_appr_request');
    if (!requestGr.get(requestSysId)) {
        response.setStatus(404);
        response.setBody({ success: false, error: 'Request not found' });
        return;
    }

    var stageGr = new GlideRecord('x_ext_appr_stage');
    stageGr.addQuery('u_request', requestSysId);
    stageGr.addQuery('u_stage_order', stageOrder);
    stageGr.setLimit(1);
    stageGr.query();
    if (!stageGr.next()) {
        response.setStatus(404);
        response.setBody({ success: false, error: 'Stage ' + stageOrder + ' not found for this request' });
        return;
    }
    var stageSysId = stageGr.sys_id.toString();

    var approverGr = new GlideRecord('x_ext_appr_approver');
    approverGr.addQuery('u_stage', stageSysId);
    approverGr.addQuery('u_approver_name', body.current_approver);
    approverGr.setLimit(1);
    approverGr.query();
    if (!approverGr.next()) {
        response.setStatus(404);
        response.setBody({ success: false, error: 'Approver with employee number ' + body.current_approver + ' not found in stage ' + stageOrder });
        return;
    }

    if (approverGr.u_status.toString() !== 'pending') {
        response.setStatus(400);
        response.setBody({ success: false, error: 'Can only replace a pending approver (current status: ' + approverGr.u_status.toString() + ')' });
        return;
    }

    var newUserGr = new GlideRecord('sys_user');
    newUserGr.addQuery('employee_number', body.new_approver);
    newUserGr.setLimit(1);
    newUserGr.query();
    if (!newUserGr.next()) {
        response.setStatus(404);
        response.setBody({ success: false, error: 'No user found with employee number: ' + body.new_approver });
        return;
    }

    var oldEmp = approverGr.u_approver_name.toString();
    approverGr.u_approver      = newUserGr.sys_id.toString();
    approverGr.u_approver_name = body.new_approver;
    approverGr.update();

    // Also update the live sysapproval_approver record if stage is active
    var sysAppGr = new GlideRecord('sysapproval_approver');
    sysAppGr.addQuery('sysapproval', stageSysId);
    sysAppGr.addQuery('state', 'requested');
    sysAppGr.setLimit(1);
    sysAppGr.query();
    if (sysAppGr.next()) {
        sysAppGr.approver = newUserGr.sys_id.toString();
        sysAppGr.update();
    }

    response.setStatus(200);
    response.setBody({
        success:            true,
        request_sys_id:     requestSysId,
        stage_order:        stageOrder,
        old_approver:       oldEmp,
        new_approver:       body.new_approver,
        new_approver_sys_id: newUserGr.sys_id.toString()
    });
})(request, response);

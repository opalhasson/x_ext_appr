/**
 * Scripted REST API — External Approval Gateway
 * Operation: Submit Approval Request
 * Method:    POST
 * URI:       /requests
 * Full URL:  https://dev388586.service-now.com/api/1359466/ext_approval_gateway/requests
 * sys_id:    0510cec1c3a90b541c70bf0d0501319f
 *
 * Request body:
 * {
 *   "item": {
 *     "title": "Budget Approval – Q3",       // required
 *     "description": "Plain text",           // optional
 *     "description_html": "<p>HTML</p>",     // optional — takes priority on portal
 *     "source_system": "SAP",                // optional
 *     "external_id": "SAP-98765",            // required
 *     "callback_url": "https://..."          // required
 *   },
 *   "stages": [
 *     {"order": 1, "type": "sequential", "label": "Manager", "approvers": ["1000123"]},
 *     {"order": 2, "type": "parallel",   "label": "Finance",  "approvers": ["1000456","1000789"]}
 *   ]
 * }
 *
 * Success: HTTP 201 — { result: { success, request_sys_id, portal_url, message } }
 * Error:   HTTP 400 — { result: { success: false, error: "..." } }
 */
(function process(/*RESTAPIRequest*/ request, /*RESTAPIResponse*/ response) {
    var body = request.body.data;

    if (!body || !body.item || !body.stages) {
        response.setStatus(400);
        response.setBody({ result: { success: false, error: 'Payload must contain item and stages' } });
        return;
    }

    var item   = body.item;
    var stages = body.stages;

    if (!item.title)        { response.setStatus(400); response.setBody({ result: { success: false, error: 'title is required' } }); return; }
    if (!item.external_id)  { response.setStatus(400); response.setBody({ result: { success: false, error: 'external_id is required' } }); return; }
    if (!item.callback_url) { response.setStatus(400); response.setBody({ result: { success: false, error: 'callback_url is required' } }); return; }

    var requestGr = new GlideRecord('x_ext_appr_request');
    requestGr.initialize();
    requestGr.u_title            = item.title;
    requestGr.u_description      = item.description      || '';
    requestGr.u_description_html = item.description_html || '';
    requestGr.u_source_system    = item.source_system    || '';
    requestGr.u_external_id      = item.external_id;
    requestGr.u_callback_url     = item.callback_url;
    requestGr.u_status           = 'pending';
    requestGr.u_current_stage    = 0;
    var requestSysId = requestGr.insert();

    if (!requestSysId) {
        response.setStatus(500);
        response.setBody({ result: { success: false, error: 'Failed to create request record' } });
        return;
    }

    for (var i = 0; i < stages.length; i++) {
        var s = stages[i];

        var stageGr = new GlideRecord('x_ext_appr_stage');
        stageGr.initialize();
        stageGr.u_request    = requestSysId;
        stageGr.u_stage_order = s.order;
        stageGr.u_stage_type = s.type  || 'sequential';
        stageGr.u_label      = s.label || '';
        stageGr.u_status     = 'pending';
        var stageSysId = stageGr.insert();

        var approvers = s.approvers || [];
        for (var j = 0; j < approvers.length; j++) {
            var empNum = approvers[j];
            var userGr = new GlideRecord('sys_user');
            userGr.addQuery('employee_number', empNum);
            userGr.setLimit(1);
            userGr.query();

            var approverGr = new GlideRecord('x_ext_appr_approver');
            approverGr.initialize();
            approverGr.u_stage         = stageSysId;
            approverGr.u_request       = requestSysId;
            approverGr.u_approver_name = empNum;
            approverGr.u_status        = 'pending';
            if (userGr.next()) approverGr.u_approver = userGr.sys_id.toString();
            approverGr.insert();
        }
    }

    var instanceUrl = gs.getProperty('glide.servlet.uri', 'https://dev388586.service-now.com/');
    var portalUrl   = instanceUrl + 'sp?id=ext_approval&request_id=' + requestSysId;

    response.setStatus(201);
    response.setBody({
        result: {
            success: true,
            request_sys_id: requestSysId,
            portal_url: portalUrl,
            message: 'Approval request created successfully'
        }
    });
})(request, response);

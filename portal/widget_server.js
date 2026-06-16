// Server Script (runs on every widget load, and on c.server.update() calls)
(function() {
    // Handle "Start Approval Process" button
    if (input && input.action === 'start') {
        var requestId = input.request_id;
        var reqGr = new GlideRecord('x_ext_appr_request');
        if (!reqGr.get(requestId)) {
            data.serverError = 'Request not found';
            return;
        }
        if (reqGr.u_status.toString() !== 'pending') {
            data.serverError = 'Request is not in pending status (current: ' + reqGr.u_status + ')';
        } else {
            var firstStage = new GlideRecord('x_ext_appr_stage');
            firstStage.addQuery('u_request', requestId);
            firstStage.addQuery('u_status', 'pending');
            firstStage.orderBy('u_stage_order');
            firstStage.setLimit(1);
            firstStage.query();
            if (firstStage.next()) {
                firstStage.u_status = 'active'; // triggers BR: EAG Stage Activated
                firstStage.update();
                reqGr.u_status = 'in_progress';
                reqGr.update();
            } else {
                data.serverError = 'No pending stages found';
                return;
            }
        }
    }

    var requestId = (input && input.request_id) || $sp.getParameter('request_id');
    if (!requestId) { data.request = null; data.stages = []; return; }

    var reqGr = new GlideRecord('x_ext_appr_request');
    if (!reqGr.get(requestId)) { data.request = null; data.stages = []; return; }

    data.request = {
        sys_id:            reqGr.sys_id.toString(),
        title:             reqGr.u_title.toString(),
        description:       reqGr.u_description.toString(),
        description_html:  reqGr.u_description_html.toString(),
        source_system:     reqGr.u_source_system.toString(),
        external_id:       reqGr.u_external_id.toString(),
        status:            reqGr.u_status.toString(),
        current_stage:     reqGr.u_current_stage.toString(),
        decision_date:     reqGr.u_decision_date.toString(),
        decision_comments: reqGr.u_decision_comments.toString()
    };

    data.stages = [];
    var stageGr = new GlideRecord('x_ext_appr_stage');
    stageGr.addQuery('u_request', requestId);
    stageGr.orderBy('u_stage_order');
    stageGr.query();
    while (stageGr.next()) {
        var stage = {
            sys_id:    stageGr.sys_id.toString(),
            order:     stageGr.u_stage_order.toString(),
            label:     stageGr.u_label.toString(),
            type:      stageGr.u_stage_type.toString(),
            status:    stageGr.u_status.toString(),
            approvers: []
        };
        var appGr = new GlideRecord('x_ext_appr_approver');
        appGr.addQuery('u_stage', stageGr.sys_id.toString());
        appGr.query();
        while (appGr.next()) {
            stage.approvers.push({
                sys_id:        appGr.sys_id.toString(),
                name:          appGr.u_approver.getDisplayValue() || appGr.u_approver_name.toString(),
                emp_num:       appGr.u_approver_name.toString(),
                status:        appGr.u_status.toString(),
                decision_date: appGr.u_decision_date.toString(),
                comments:      appGr.u_comments.toString()
            });
        }
        data.stages.push(stage);
    }
})();

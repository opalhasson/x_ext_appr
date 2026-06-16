/**
 * ExternalApprovalManager
 * Script Include — Global scope
 * sys_id: f31f7181c3a90b541c70bf0d0501310a
 *
 * Manages the External Approval Gateway request lifecycle:
 *   - activateStage(stageSysId)        — creates sysapproval_approver records for a stage
 *   - advanceRequest(requestSysId)     — activates next pending stage, or completes + fires callback
 *   - rejectStage(stageSysId, reqId)   — cancels all remaining stages, marks rejected, fires callback
 *   - _fireCallback(requestGr)         — POSTs result payload to callback_url
 */
var ExternalApprovalManager = Class.create();
ExternalApprovalManager.prototype = {
    initialize: function() {},

    activateStage: function(stageSysId) {
        var stageGr = new GlideRecord('x_ext_appr_stage');
        if (!stageGr.get(stageSysId)) return;
        var requestSysId = stageGr.u_request.toString();

        var reqGr = new GlideRecord('x_ext_appr_request');
        if (reqGr.get(requestSysId)) {
            reqGr.u_status = 'in_progress';
            reqGr.u_current_stage = stageGr.u_stage_order.toString();
            reqGr.update();
        }

        // Create sysapproval_approver records so approvers get native inbox/email notifications
        var approverGr = new GlideRecord('x_ext_appr_approver');
        approverGr.addQuery('u_stage', stageSysId);
        approverGr.addQuery('u_status', 'pending');
        approverGr.query();
        while (approverGr.next()) {
            var aprv = new GlideRecord('sysapproval_approver');
            aprv.initialize();
            aprv.source_table = 'x_ext_appr_stage';
            aprv.sysapproval   = stageSysId;
            aprv.approver      = approverGr.u_approver.toString();
            aprv.state         = 'requested';
            aprv.comments      = 'Approval requested for: ' + stageGr.u_label.toString();
            aprv.insert();
        }
    },

    advanceRequest: function(requestSysId) {
        var requestGr = new GlideRecord('x_ext_appr_request');
        if (!requestGr.get(requestSysId)) return;

        // Find the next pending stage (lowest order)
        var stageGr = new GlideRecord('x_ext_appr_stage');
        stageGr.addQuery('u_request', requestSysId);
        stageGr.addQuery('u_status', 'pending');
        stageGr.orderBy('u_stage_order');
        stageGr.setLimit(1);
        stageGr.query();

        if (stageGr.next()) {
            stageGr.u_status = 'active';
            stageGr.update();
            this.activateStage(stageGr.sys_id.toString());
        } else {
            // No more pending stages — request fully approved
            requestGr.u_status            = 'approved';
            requestGr.u_decision_date     = new GlideDateTime();
            requestGr.u_decision_comments = 'All stages approved';
            requestGr.update();
            this._fireCallback(requestGr);
        }
    },

    rejectStage: function(stageSysId, requestSysId) {
        var requestGr = new GlideRecord('x_ext_appr_request');
        if (!requestGr.get(requestSysId)) return;

        // Mark the rejecting stage
        var rejStageGr = new GlideRecord('x_ext_appr_stage');
        if (rejStageGr.get(stageSysId)) {
            rejStageGr.u_status = 'rejected';
            rejStageGr.update();
        }

        // Cancel all remaining pending/active stages and their approvers
        var stageGr = new GlideRecord('x_ext_appr_stage');
        stageGr.addQuery('u_request', requestSysId);
        stageGr.addQuery('u_status', 'IN', 'pending,active');
        stageGr.query();
        while (stageGr.next()) {
            stageGr.u_status = 'cancelled';
            stageGr.update();
            var appGr = new GlideRecord('x_ext_appr_approver');
            appGr.addQuery('u_stage', stageGr.sys_id.toString());
            appGr.addQuery('u_status', 'pending');
            appGr.query();
            while (appGr.next()) {
                appGr.u_status = 'cancelled';
                appGr.update();
            }
        }

        // Cancel open sysapproval_approver records for this request's stages
        var sysAppGr = new GlideRecord('sysapproval_approver');
        sysAppGr.addQuery('source_table', 'x_ext_appr_stage');
        sysAppGr.addQuery('state', 'requested');
        sysAppGr.query();
        while (sysAppGr.next()) {
            var chkStage = new GlideRecord('x_ext_appr_stage');
            if (chkStage.get(sysAppGr.sysapproval.toString()) &&
                chkStage.u_request.toString() === requestSysId) {
                sysAppGr.state = 'not requested';
                sysAppGr.update();
            }
        }

        // Mark request rejected
        requestGr.u_status            = 'rejected';
        requestGr.u_decision_date     = new GlideDateTime();
        requestGr.u_decision_comments = 'Stage rejected';
        requestGr.update();

        this._fireCallback(requestGr);
    },

    _fireCallback: function(requestGr) {
        var callbackUrl = requestGr.u_callback_url.toString();
        if (!callbackUrl) return;

        var payload = {
            external_id:    requestGr.u_external_id.toString(),
            request_sys_id: requestGr.sys_id.toString(),
            result:         requestGr.u_status.toString(),
            decided_at:     requestGr.u_decision_date.toString(),
            comments:       requestGr.u_decision_comments.toString(),
            source_system:  requestGr.u_source_system.toString()
        };

        try {
            var rm = new sn_ws.RESTMessageV2();
            rm.setEndpoint(callbackUrl);
            rm.setHttpMethod('POST');
            rm.setRequestHeader('Content-Type', 'application/json');
            rm.setRequestBody(JSON.stringify(payload));
            rm.execute();
        } catch (e) {
            gs.error('ExternalApprovalManager: Callback failed for ' + requestGr.sys_id + ': ' + e.message);
        }
    },

    type: 'ExternalApprovalManager'
};

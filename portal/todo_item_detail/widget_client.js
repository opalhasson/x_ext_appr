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
